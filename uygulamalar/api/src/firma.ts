import { sureKur } from './sure.js';
import { icCagri, icCagriKaydet } from './ic_cagri.js';
import { rolId } from './ihbar.js';
import type { FastifyInstance, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { bildir } from './bildirim.js';
import { izYaz } from './denetim.js';
import { dosyaErisimi } from './dosya.js';
import { dilKod, doganGorevAc, yatTarafinaYaz } from './ihbar.js';
import { kartAc, kartKapat, kartGuncelle, kartlariKapat } from './is_motoru.js';
import { kapanisKaydet } from './kapanis.js';
import { tamOturumGerekli, type Baglam } from './kimlik.js';
import { coz, totpDogrula } from './kripto.js';
import { altNumara, sayac, teklifSayaciBaslat } from './sure.js';
import { belgeUret } from './belge_uret.js';
import { performansOlayIsle } from './karne.js';
import { isBasiAvansEngeli } from './tedarik.js';
import { kosulEngeli } from './onay_ek.js';
import { askiIsKararlariAc, askiIsKararlariniKapat, gorevlendirmeKontrolu, klasBildirimSonu, ON_KOSULLAR } from './firma_ek.js';
import { ilaveIsYetkiEngeli, yabanciBayrakEngeli } from './teslim_ek.js';
import { isAcmaEngeli as blokeSozlesmeDisi, sozlesmeEngeli } from './alacak.js';
import { isDurduBildir } from './saha_kayit.js';
import { ekonomikKilitEngeli } from './yat_degeri.js';
import { caymaEngeli, firmaAralikIsaretle, isGunuSonu, parasalZincir, parametre, sonMakam, yururlukSurumu } from './teklif.js';
import { islemde } from './vt.js';
import { UUID, firmaVergiNoGecerli, sayiGirdi } from './yat.js';
import { belgeBagiKaydet } from './belge.js';
import { ilerlemeEngeli, kabulEngeli, planEngeli } from './kalite.js';
import { yatDegeriEngeli } from './yat_degeri.js';
import { izinGerekli, izinlerdenBiriGerekli, kullaniciIzinleri } from './yetki.js';
import { rolSahipleri, zinciriDuzelt } from './makam.js';
import { gunAy, metinGetir, miktarBicim as miktarMetni, tutar } from './metin.js';
import { raporSonZamani } from './rapor.js';
import { dosyaAlanYaz, SIMDI, beklemedeIsaretiKayitGuncelle, esit, beklemedeIsaretiEkleFirma } from './dosya_arayuz.js';
import { hesapGuncelle } from './kimlik_arayuz.js';
import { firmaFiyatKalemiKayitEkle } from './onay_arayuz.js';
import { kabulKaydiEkleFirma } from './kalite_arayuz.js';
import { sapmaKaydiGuncelleEkIsEmriRef } from './saha_arayuz.js';
import { firmaFiyatTeklifiEkleFirma, firmaFiyatTeklifiGuncelleToplamEur } from './teklif_arayuz.js';
import { unvanTurkce } from './unvan.js';
import { ETKIN_ROL_ATAMASI } from './etkin_rol.js';
import { R2 } from './para.js';

type Db = Pool | PoolClient;
const GRUP = 'İş Birliği Firması';
/** EKS-9 (CEO 19.12.2026): Firma Sicilini kayıt yapan Paydaş Yönetimi Uzmanı ve karar veren Strateji ve Paydaş İlişkileri Direktörü görür; kayıt uçları firma.kayit ile kalır. */
export const SICIL_OKUMA = ['firma.kayit', 'firma.onay'];
/**
 * ONZ-1 A (CEO 31.12.2026): iş emri onay zinciri kılavuzdaki gibidir: Teknik ve Operasyon Direktörü onaya gönderir, Ticari İşler Direktörü parasal onayı verir;
 * 5.000 / 10.000 EUR üstünde aynı kart Genel Müdür Yardımcısı / CEO'ya çıkar (ADM-1 F4(a)). İSE-1/İSE-2: iş emrini Teknik Müdür çıkarır; acil iş emri (AC) Operasyon
 * Müdüründe kalır, onun zinciri değişmedi.
 */
const ARA_ISLEM = ['Teknik ve Operasyon Direktörü'];
const ARA_ACIL = ['Operasyon Müdürü'];
/** YG-1483: firmanın iş emri kabul süresi önceliğin ilk yanıt süresidir (takvim saati). */
const YANIT_SAAT: Record<string, number> = { Kritik: 0.5, Yüksek: 2, Normal: 4, Planlı: 8 };

/** KYR-1: firma kayıt rolleri; ana rol + ek roller (çoklu). */
export const KAYIT_ROLLERI = ['Çözüm Ortağı', 'Tedarikçi', 'Tesis'];
/** Ek rolleri doğrular: geçerli, tekrarsız ve ana rolden farklı; geçersizse null. */
export function ekRolDenetle(ana: string, ek: unknown): string[] | null {
  if (ek === undefined || ek === null) return [];
  if (!Array.isArray(ek) || ek.some((x) => typeof x !== 'string' || !KAYIT_ROLLERI.includes(x) || x === ana)) return null;
  return KAYIT_ROLLERI.filter((x) => ek.includes(x));
}

/** DNT-Ö2 (CEO 16.12.2026): ek kayıt rolü, o role bağlı açık iş varken kaldırılamaz; açık işin açıklaması döner, yoksa null. */
/**
 * T3-104: ilerleme kaleminin kalanı. Sınır kalem miktarı + teknik pay (aynı açıklamalı kalemlerin toplamı); kalan = sınır − doğrulanmış (gerçekleşen) − doğrulama
 * bekleyen ve iade edilmemiş kayıtlar (haric verilirse o kayıt sayılmaz). Ölçülemeyen (tahmini) kalemde denetim yapılmaz.
 */
export async function ilerlemeKalani(db: Db, isEmri: string, kalem: string, haric: string | null = null) {
  const k = (await db.query(`SELECT coalesce(sum(miktar + teknik_pay), 0)::float sinir, coalesce(sum(gerceklesen_miktar), 0)::float gerceklesen, bool_or(olculemez) olculemez, min(birim) birim FROM is_emri_kalemi WHERE is_emri_ref = $1 AND aciklama = $2`, [isEmri, kalem])).rows[0];
  const bekleyen = (await db.query(`SELECT coalesce(sum(miktar), 0)::float n FROM is_emri_ilerleme WHERE is_emri_ref = $1 AND aciklama = $2 AND NOT dogrulandi AND iade_zamani IS NULL AND ($3::bigint IS NULL OR kimlik <> $3)`, [isEmri, kalem, haric])).rows[0].n as number;
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  return { sinir: r3(k.sinir), gerceklesen: r3(k.gerceklesen), bekleyen: r3(bekleyen), kalan: Math.max(0, r3(k.sinir - k.gerceklesen - bekleyen)), olculemez: Boolean(k.olculemez), birim: (k.birim ?? '') as string };
}

/**
 * SDL-K13 (CEO 31.12.2026): iş emrindeki doğrulanmamış ve iade edilmemiş ilerleme kayıtlarını (kayıt sırasıyla) doğrular; doğrulanan miktar kalemin gerçekleşenine
 * eklenir ve dosyanın ilerleme yüzdesi güncellenir. T3-104 sınırı korunur: kalemin kalanını (miktar + teknik pay − doğrulanmış) aşan kayıt gerekçesiyle firmaya iade
 * edilir. Hakediş doğrulamasında ve teknik kabulde çağrılır; ayrı doğrulama adımı yoktur.
 */
export async function bekleyenIlerlemeyiDogrula(c: PoolClient, isEmri: string, dosya: string, yapan: string, neden: string): Promise<{ dogrulanan: number; iade: number }> {
  const l = (await c.query(`SELECT kimlik, aciklama, miktar FROM is_emri_ilerleme WHERE is_emri_ref = $1 AND NOT dogrulandi AND iade_zamani IS NULL ORDER BY zaman, kimlik FOR UPDATE`, [isEmri])).rows;
  let dogrulanan = 0; let iade = 0;
  for (const x of l) {
    const k = (await c.query(`SELECT coalesce(sum(miktar + teknik_pay), 0)::float sinir, coalesce(sum(gerceklesen_miktar), 0)::float gerceklesen, bool_or(olculemez) olculemez FROM is_emri_kalemi WHERE is_emri_ref = $1 AND aciklama = $2`, [isEmri, x.aciklama])).rows[0];
    if (!k.olculemez && Number(x.miktar) > Number(k.sinir) - Number(k.gerceklesen) + 1e-9) {
      await c.query(`UPDATE is_emri_ilerleme SET iade_gerekcesi = $2, iade_eden_ref = $3, iade_zamani = now() WHERE kimlik = $1`, [x.kimlik, 'Kayıt kalemin kalan miktarını aşıyor; doğru miktarla yeniden giriniz.', yapan]); iade++; continue;
    }
    await c.query(`UPDATE is_emri_ilerleme SET dogrulandi = true, dogrulayan_ref = $2 WHERE kimlik = $1`, [x.kimlik, yapan]);
    await c.query(`UPDATE is_emri_kalemi SET gerceklesen_miktar = gerceklesen_miktar + $3 WHERE is_emri_ref = $1 AND aciklama = $2`, [isEmri, x.aciklama, x.miktar]);
    dogrulanan++;
  }
  if (l.length) {
    await ilerlemeHesapla(c, dosya);
    await izYaz(c, { aktor: yapan, eylem: 'İlerleme Kayıtları Doğrulandı', nesneTuru: 'İş Emri', nesneKimligi: isEmri, yeni: { dogrulanan, iade, neden }, sonuc: 'Başarılı' });
  }
  return { dogrulanan, iade };
}

export async function ekRolAcikIs(db: Db, kurulus: string, rol: string): Promise<string | null> {
  const say = async (sql: string) => Number((await db.query(sql, [kurulus])).rows[0].n);
  if (rol === 'Çözüm Ortağı') { const n = await say(`SELECT count(*) n FROM is_emri WHERE kurulus_ref = $1 AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti', 'Kapalı')`); return n ? `firmanın ${n} açık iş emri var.` : null; }
  if (rol === 'Tedarikçi') {
    const s = await say(`SELECT count(*) n FROM tedarik_siparisi WHERE kurulus_ref = $1 AND statu IN ('Onay Bekliyor', 'Verildi', 'Kısmi Teslim', 'Teslim Alındı')`); if (s) return `firmanın ${s} açık siparişi var.`;
    const t = await say(`SELECT count(*) n FROM tedarikci_teklif_talebi WHERE kurulus_ref = $1 AND durum = 'Yanıt Bekliyor'`); return t ? `firmanın yanıt bekleyen ${t} teklif talebi var.` : null;
  }
  if (rol === 'Tesis') {
    const t = await say(`SELECT count(*) n FROM tesis_talebi WHERE kurulus_ref = $1 AND durum = 'Yanıt Bekliyor'`); if (t) return `firmanın yanıt bekleyen ${t} tesis talebi var.`;
    const d = await say(`SELECT count(*) n FROM dosya d JOIN firma_tesisi x ON x.kimlik = d.bulundugu_tesis_ref WHERE x.kurulus_ref = $1 AND d.statu NOT IN ('Kapalı', 'İptal')`); return d ? `firmanın tesisinde bulunan ${d} açık dosyalı yat var.` : null;
  }
  return null;
}

/** BLD-02 metninde [tarih] iki kez geçer: başlangıç ve planlanan teslim. */
export function bld02Alanlari(yat: string, bas: Date, teslim: Date | string | null, web: string): Record<string, string | string[]> {
  const f = (x: Date | string) => new Date(x).toLocaleDateString('tr-TR', { timeZone: 'Europe/Istanbul' });
  const tarih = [f(bas), teslim ? f(teslim) : 'belirlendiğinde tarafınıza bildirilecek tarih'];
  return { Yat: yat, Yacht: yat, tarih, date: [f(bas), teslim ? f(teslim) : 'to be notified'], 'bağlantı': web, link: web };
}

/** YG-308, Cilt II §5.4: Y2 ≥3 yıl, ≥10 doğrulanmış iş, son 12 ayda ≤1 majör; Y3 ≥5 yıl, ≥25 iş, belgeli usta/mühendis, karne ≥70; Y4 ≥10 yıl, ≥50 iş, üretici yetkisi veya klas onayı ve mühendislik kapasitesi, karne ≥85. Ölçütün birini karşılamayan bir alt seviyeden kaydedilir. */
export async function yetkinlikOnerisi(db: Db, firma: string, brans: string, g: { deneyim: number; belgeli: boolean; uretici: boolean; muhendislik: boolean }) {
  const isSayisi = Number((await db.query(`SELECT count(*) n FROM is_emri WHERE kurulus_ref = $1 AND ana_brans = $2 AND statu IN ('Tamamlandı', 'Kapalı')`, [firma, brans])).rows[0].n);
  const majorSon12 = Number((await db.query(`SELECT count(*) n FROM uygunsuzluk u LEFT JOIN is_emri e ON e.kimlik = u.is_emri_ref WHERE coalesce(u.sorumlu_firma_ref, e.kurulus_ref) = $1 AND u.sinif IN ('Majör', 'Kritik') AND u.olusturma_zamani > now() - interval '12 months'`, [firma])).rows[0].n);
  const kp = (await db.query(`SELECT donem_puani FROM performans_donem_puani WHERE kurulus_ref = $1 AND NOT coalesce(yetersiz_veri, false) ORDER BY donem_sonu DESC LIMIT 1`, [firma])).rows[0]?.donem_puani;
  const karne = kp === undefined || kp === null ? null : Number(kp);
  const dy = Number.isFinite(g.deneyim) ? g.deneyim : 0;
  const y2 = dy >= 3 && isSayisi >= 10 && majorSon12 <= 1;
  const y3 = y2 && dy >= 5 && isSayisi >= 25 && g.belgeli && karne !== null && karne >= 70;
  const y4 = y3 && dy >= 10 && isSayisi >= 50 && g.uretici && g.muhendislik && karne !== null && karne >= 85;
  const seviye = y4 ? 'Y4' : y3 ? 'Y3' : y2 ? 'Y2' : 'Y1';
  const gerekce = `deneyim ${dy} yıl · doğrulanmış iş ${isSayisi} · son 12 ay majör ${majorSon12} · karne ${karne === null ? 'yok' : karne.toLocaleString('tr-TR')}`;
  return { seviye, isSayisi, majorSon12, karne, deneyim: dy, gerekce };
}
/** firmaUygunlugu kurallarının toplu (tek sorgulu) karşılığı; mesajlar aynıdır. */
function uygunlukEngeli(f: { kayit_asamasi: string; ag_statusu: string | null; dolan_belge: string | null; brans_var: boolean }): string | null {
  if (!['Onaylı', 'Koşullu Onaylı'].includes(f.kayit_asamasi)) return 'Firmanın kaydı onaylı değildir.';
  if (f.ag_statusu !== 'Aktif' && f.ag_statusu !== 'Kısıtlı') return `Firmanın ağ statüsü uygun değildir: ${f.ag_statusu}.`;
  if (f.dolan_belge) return `Firmanın belgesinin süresi dolmuştur: ${f.dolan_belge}.`;
  if (!f.brans_var) return 'Firma bu branşta yetkili değildir.';
  return null;
}
/** DMO-2: konum eşleşmesinde anlam taşımayan genel kelimeler (tr_norm biçiminde). */
export const BOLGE_GENEL_KELIME = new Set(['marina', 'marinasi', 'marin', 'port', 'liman', 'limani', 'yat', 'yati', 'yatlimani', 'cekek', 'cekekyeri', 'tersane', 'tersanesi', 've']);
/** DMO-2: konumdan anlamlı kelimeler (tr_norm uygulanmış metinden; noktalama ve genel kelimeler atılır). */
export const anlamliKelimeler = (normMetin: string) => normMetin.split(/[^\p{L}\p{N}]+/u).filter((k) => k.length >= 2 && !BOLGE_GENEL_KELIME.has(k));
/**
 * YG-303, YG-322: dosyanın bölgesi; konum bağlama noktası adıyla eşleşirse o noktanın bölgesi, eşleşmezse seçilen bölge (yoksa null, denetim yapılmaz).
 * DMO-2 (28.12.2026): önce tam alt dize eşleşmesi (en uzun ad) aranır; yoksa kelime bazlı eşleşme: konumdaki anlamlı kelimelerin (genel kelimeler hariç) HEPSİ
 * nokta adının kelimeleri arasında geçiyorsa aday olur ("Viaport Marina" → "Viaport Tuzla Marina"). Adaylar tek bölgedeyse o bölge alınır; farklı bölgedeyse
 * eşleşme sayılmaz. Birleştirilmiş (mükerrer) nokta sayılmaz. Karşılaştırma tr_norm ile küçük harf ve aksansızdır.
 */
export async function dosyaBolgesi(db: Db, dosya: string): Promise<string | null> {
  const d = (await db.query(`SELECT d.secilen_bolge, d.konum, tr_norm(coalesce(d.konum, '')) k,
      (SELECT n.bolge FROM baglama_noktasi n WHERE n.bolge IS NOT NULL AND (n.mukerrer_karari IS DISTINCT FROM 'Birleştirildi') AND d.konum IS NOT NULL AND length(trim(d.konum)) > 2
        AND (lower(d.konum) LIKE '%' || lower(n.ad) || '%' OR lower(n.ad) LIKE '%' || lower(d.konum) || '%') ORDER BY length(n.ad) DESC LIMIT 1) tam
    FROM dosya d WHERE d.kimlik = $1`, [dosya])).rows[0];
  if (!d) return null;
  const kelimeler = d.konum && String(d.konum).trim().length > 2 ? anlamliKelimeler(String(d.k)) : [];
  if (d.tam && kelimeler.length) return d.tam; // yalnız genel kelimeden oluşan konum ("Marina") hiçbir noktayla eşleşmez
  if (kelimeler.length) {
    const bolgeler = new Set<string>();
    for (const n of (await db.query(`SELECT bolge, tr_norm(ad) ad FROM baglama_noktasi WHERE bolge IS NOT NULL AND (mukerrer_karari IS DISTINCT FROM 'Birleştirildi')`)).rows) {
      const ak = new Set(String(n.ad).split(/[^\p{L}\p{N}]+/u));
      if (kelimeler.every((k) => ak.has(k))) bolgeler.add(n.bolge as string);
    }
    if (bolgeler.size === 1) return [...bolgeler][0]!;
  }
  return d.secilen_bolge ?? null;
}

/** YG-330: aynı branştaki geçmiş iş emirlerinin en az yarısında tehlikeli atık işaretlendiyse öneri verilir. */
export async function atikOnerisi(db: Db, branslar: string[]) {
  if (!branslar.length) return { oneri: false, toplam: 0, tehlikeli: 0 };
  const r = (await db.query(`SELECT count(*)::int n, (count(*) FILTER (WHERE tehlikeli_atik))::int t FROM is_emri WHERE ana_brans = ANY($1)`, [branslar])).rows[0];
  return { oneri: r.n > 0 && 2 * r.t >= r.n, toplam: r.n as number, tehlikeli: r.t as number };
}

export async function firmaUygunlugu(db: Db, firma: string, brans?: string | null, bolge?: string | null): Promise<string | null> {
  const f = (await db.query(`SELECT kayit_asamasi, ag_statusu FROM kurulus WHERE kimlik = $1`, [firma])).rows[0];
  if (!f) return 'Firma bulunamadı.';
  if (!['Onaylı', 'Koşullu Onaylı'].includes(f.kayit_asamasi)) return 'Firmanın kaydı onaylı değildir.';
  if (f.ag_statusu !== 'Aktif' && f.ag_statusu !== 'Kısıtlı') return `Firmanın ağ statüsü uygun değildir: ${f.ag_statusu}.`;
  // YG-342: süresi dolmuş belge görevlendirmeye engeldir; geçmiş işi geçersiz saymaz.
  const b = (await db.query(`SELECT tur FROM sicil_belgesi WHERE kurulus_ref = $1 AND gecerlilik_bitis < current_date ORDER BY tur LIMIT 1`, [firma])).rows[0];
  if (b) return `Firmanın belgesinin süresi dolmuştur: ${b.tur}.`;
  if (brans && !(await db.query(`SELECT 1 FROM brans_yetkinligi WHERE kurulus_ref = $1 AND ana_brans = $2 AND durum = 'Aktif' LIMIT 1`, [firma, brans])).rowCount) return 'Firma bu branşta yetkili değildir.';
  // YG-303: bölge kapsamlı yetki yalnız kendi bölgesinde geçerlidir; Mobil Ekip ve Ulusal kapsam ile bölgesi tanımsız eski kayıt bölge denetimine takılmaz.
  // Komşu Bölge Tablosu: Komşu kapsamlı yetki firmanın kendi bölgesinde ve komşu bölgelerinde geçerlidir.
  if (brans && bolge && !(await db.query(`SELECT 1 FROM brans_yetkinligi WHERE kurulus_ref = $1 AND ana_brans = $2 AND durum = 'Aktif' AND (kapsama IN ('Mobil Ekip', 'Ulusal') OR bolge IS NULL OR lower(bolge) = lower($3)
      OR (kapsama = 'Komşu' AND EXISTS (SELECT 1 FROM komsu_bolge k WHERE lower(k.bolge) = lower(brans_yetkinligi.bolge) AND lower(k.komsu) = lower($3)))) LIMIT 1`, [firma, brans, bolge])).rowCount) return `Firma bu branşta ${bolge} bölgesinde yetkili değildir.`;
  return null;
}

let portalAdresi = ''; // YG-1505: BLD-78 bağlantısı (firmaYollari kurulurken)
/** YG-1446 (K-213): yat sahibinin kendi onayladığı teklife dayanan ON iş emri firma tarafından kabul edilince BLD-01 bir kez gider; sigortalı teklifte BLD-38/39 kullanılır. */
export async function bld01Gonder(c: PoolClient, isEmri: string, baglanti: string): Promise<boolean> {
  const r = (await c.query(`SELECT e.baslangic_tarihi, e.teklif_ref, d.dosya_no, d.yazisma_dili, d.vefat_isareti, y.yat_adi, t.telefon, t.eposta FROM is_emri e JOIN fiyat_teklifi f ON f.kimlik = e.teklif_ref JOIN dosya d ON d.kimlik = e.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref
    LEFT JOIN dosya_tarafi t ON t.dosya_ref = d.kimlik AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif WHERE e.kimlik = $1 AND e.is_emri_turu = 'ON' AND f.teklif_muhatabi = 'Yat Sahibi' ORDER BY (t.telefon IS NOT NULL OR t.eposta IS NOT NULL) DESC LIMIT 1`, [isEmri])).rows[0];
  if (!r || !r.baslangic_tarihi || r.vefat_isareti || (!r.telefon && !r.eposta)) return false;
  const tarih = (await import('./metin.js')).gunAy(r.baslangic_tarihi);
  await yatTarafinaYaz(c, { olay: `bld01:${r.teklif_ref}`, kod: 'BLD-01', dil: dilKod(r.yazisma_dili), konu: `${r.dosya_no} Planlama`, telefon: r.telefon, eposta: r.eposta,
    alanlar: { Yat: r.yat_adi, Yacht: r.yat_adi, 'Dosya No': r.dosya_no, 'File No': r.dosya_no, tarih, date: tarih, 'bağlantı': baglanti, link: baglanti } });
  return true;
}

export const GARANTI_KAYNAKLARI = ['İşçilik', 'Firma Tedariki', 'Üretici', 'Müşteri Tedariki']; // YG-082

async function yayimla(c: PoolClient, e: { kimlik: string; is_emri_no: string; dosya_ref: string; kurulus_ref: string }, simdi = new Date()) {
  const d = (await c.query(`SELECT d.oncelik, e.is_emri_turu, (d.kesifsiz_teklif_izni IS NOT NULL) kesifsiz FROM dosya d JOIN is_emri e ON e.kimlik = $2 WHERE d.kimlik = $1`, [e.dosya_ref, e.kimlik])).rows[0];
  // YG-326: yanıt sonu Pazar, resmî tatil veya 22:00-08:00 arasına düşerse ilk çalışma günü 12:00'a kayar; Kritikte kaydırma yoktur.
  const { bitisKaydir, tatilGunleri } = await import('./sure.js');
  const son = bitisKaydir(new Date(simdi.getTime() + (YANIT_SAAT[d.oncelik] ?? 24) * 3_600_000), d.oncelik, await tatilGunleri(c), await tatilGunleri(c, true)).bitis;
  await c.query(`UPDATE is_emri SET statu = 'Kabul Bekliyor', yayim_zamani = $2, yanit_son = $3, guncelleme_zamani = now() WHERE kimlik = $1`, [e.kimlik, simdi, son]);
  await (await import('./portallar.js')).isProgramiTesisSatirlari(c, e); // YG-1447
  const kisiler = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [e.kurulus_ref])).rows.map((r) => r.kullanici_ref as string);
  // YG-1518: kabul son zamanı ve kabulden sonraki Teknik Rapor / Fiyat Teklifi süresi bildirimde yazılır.
  const rs = Math.round(((await raporSonZamani(c, d.oncelik, simdi)).getTime() - simdi.getTime()) / 3_600_000);
  const saat = Math.max(1, Math.round((son.getTime() - simdi.getTime()) / 3_600_000)); const TUR: Record<string, string> = { KN: 'Keşif', AC: 'Acil Tedbir', ON: 'Onarım', EK: 'Ek İş', GR: 'Garanti', PH: 'Planlı Hizmet' };
  const bld78 = await (await import('./metin.js')).metinGetir(c, 'BLD-78', 'tr', { 'İş Emri No': e.is_emri_no, tür: TUR[d.is_emri_turu] ?? d.is_emri_turu, süre: `${saat} saat`, 'bağlantı': portalAdresi }); // YG-1505
  const ozet = `${bld78} Kabul son zamanı: ${son.toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Istanbul' })}.${d.is_emri_turu === 'KN' ? ` Teknik Rapor ve Fiyat Teklifi süresi: kabulden itibaren ${rs} saat.` : ''}`; // Y-06 (K38): rapor ve teklif süresi yalnız keşif iş emrinde yazılır (onarım iş emrinde anlamsızdı)
  // KŞF-Z1 (CEO 02.01.2027): keşifsiz izinli dosyada keşif iş emri kabul ve keşif tarihi istemez; firmaya yalnız Teknik Rapor ve Fiyat Teklifi ricası gider (U2-008 metni).
  const ks = d.is_emri_turu === 'KN' && d.kesifsiz;
  await bildir(c, { olay: `is-emri:${e.kimlik}`, kullanicilar: kisiler, baslik: ks ? `${e.is_emri_no} · Keşif Yapılmadan Teknik Rapor ve Fiyat Teklifi` : `Yeni İş Emri: ${e.is_emri_no}`, ozet: ks ? 'Bu dosyada keşif yapılmadan teklif hazırlanacaktır. Keşif tarihi girmeniz ve iş emrini ayrıca kabul etmeniz gerekmez; iş emrini açıp Teknik Rapor ve Fiyat Teklifinizi göndermenizi rica ederiz.' : ozet, oncelik: d.oncelik, eposta: true, sms: true }, simdi); // YG-328
  // YG-665: iş emri PDF'i firmanın kurumsal adresine ekli gider; fiyat içermez.
  const ep = (await c.query(`SELECT kurumsal_eposta FROM kurulus WHERE kimlik = $1`, [e.kurulus_ref])).rows[0]?.kurumsal_eposta as string | null;
  await belgeUret(c, { tur: 'İş Emri', nesne: e.kimlik, dosya: e.dosya_ref, gonder: ep ? { olay: `is-emri-pdf:${e.kimlik}`, eposta: ep, konu: `Yeni İş Emri: ${e.is_emri_no}`, metin: `Yeni İş Emri: ${e.is_emri_no}`, acil: true } : undefined });
}

/**
 * F2b (CEO 26.12.2026): keşif iş emri onaylanınca (mali limit 0 ise onaysız oluşunca) program önce dosyaya Muhasebe ve Finans Uzmanını atar (tek uzman kuralı,
 * ticari_atama.ts), sonra iş emrini firmaya kendiliğinden gönderir; keşif süresi gönderimle başlar (YG-042, KSF-1). Dosya Sorumlusunun "Firmaya Gönder" adımı
 * akıştan çıkar; firma o anda uygun değilse (askı, sözleşme vb.) eski görev açılır ve engel görevde yazılır. Elle gönderim ucu (/is-emri/:id/firmaya-gonder) yerinde kalır.
 */
export async function kesifIsEmriniGonder(c: PoolClient, e: { kimlik: string; is_emri_no: string; dosya_ref: string; kurulus_ref: string }): Promise<'Gönderildi' | 'Görev'> {
  const kt = await import('./kesif_talebi.js');
  await kartKapat(c, kt.KESIF_HAZIR, e.dosya_ref);
  await (await import('./ticari_atama.js')).ticariSorumluKendiliginden(c, e.dosya_ref);
  const engel = await firmaUygunlugu(c, e.kurulus_ref, null);
  if (engel) {
    await kt.gonderimeHazirla(c, e);
    await kartGuncelle(c, { tur: kt.FIRMAYA_GONDER, nesne: e.kimlik, durum: ['Bekliyor'] }, { ozetEk: ` Firma şu an uygun değil: ${engel}` });
    return 'Görev';
  }
  const onceki = (await c.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND kimlik <> $2 AND yayim_zamani IS NOT NULL LIMIT 1`, [e.dosya_ref, e.kimlik])).rowCount;
  const simdi = new Date(); await yayimla(c, e, simdi);
  if (!onceki) { const d = (await c.query(`SELECT oncelik, (SELECT km FROM kesif k WHERE k.dosya_ref = x.kimlik ORDER BY k.planlanan_baslangic DESC LIMIT 1) km FROM dosya x WHERE x.kimlik = $1`, [e.dosya_ref])).rows[0]; await sureKur(c, { tur: 'Keşif', oncelik: d.oncelik, baslangic: simdi, dosya: e.dosya_ref, km: d.km === null ? null : Number(d.km) }); }
  await kartKapat(c, kt.FIRMAYA_GONDER, e.kimlik);
  await izYaz(c, { eylem: 'Keşif İş Emri Firmaya Kendiliğinden Gönderildi', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, sonuc: 'Başarılı' });
  return 'Gönderildi';
}

/** MTN-4: Çözüm Ortağının portal kullanıcılarına yaşam döngüsü bildirimi (portal + e-posta); portal kullanıcısı yoksa gönderilmez. */
async function cozumOrtaginaBildir(db: Db, id: string, kod: string, baslik: string, alanlar: Record<string, string>) {
  const f = (await db.query(`SELECT ticari_unvan, kayit_rolleri FROM kurulus WHERE kimlik = $1`, [id])).rows[0];
  const alicilar = (await db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [id])).rows.map((r) => r.kullanici_ref as string);
  if (!f?.kayit_rolleri?.includes('Çözüm Ortağı') || !alicilar.length) return;
  await bildir(db, { olay: `${kod.toLowerCase()}:${id}:${new Date().toISOString().slice(0, 16)}`, kullanicilar: alicilar, baslik: `${f.ticari_unvan} · ${baslik}`, ozet: await metinGetir(db, kod, 'tr', { Firma: f.ticari_unvan, ...alanlar }), eposta: true });
}

/** EKS-9 (CEO 19.12.2026; YG-1659, K-178): acil güvenlik gerektiren durumda Paydaş Yönetimi Uzmanının derhâl uyguladığı geçici askı, Strateji ve Paydaş İlişkileri Direktörünün teyidine gider. */
export const ACIL_ASKI_TEYIDI = 'Acil Geçici Askı Teyidi';
const ACIL_ASKI_EYLEMI = 'Acil Güvenlik: Geçici Askı';
// Onayla: askı sürer (kalıcı askı gerekiyorsa mevcut akışla yürür). Reddet: firma hâlâ Geçici Askıdaysa askı öncesi statüye döner ve firmaya statü kararı (BLD-105) gider.
// Açılmış Geçici Askı İş Kararları kendiliğinden kapanmaz (karar kaydının iptal değeri yoktur); Dosya Sorumlusu kararını verir.
kapanisKaydet(ACIL_ASKI_TEYIDI, async (c, k, karar, yapan) => {
  if (karar !== 'Reddet' || !k.nesne_kimligi) return;
  const onceki = (await c.query(`SELECT eski_deger->>'ag' ag FROM denetim_izi WHERE eylem = $2 AND nesne_kimligi = $1 ORDER BY kimlik DESC LIMIT 1`, [k.nesne_kimligi, ACIL_ASKI_EYLEMI])).rows[0]?.ag as string | undefined;
  if (!onceki || !['Aktif', 'Kısıtlı'].includes(onceki)) return;
  if (!(await c.query(`UPDATE kurulus SET ag_statusu = $2, son_statu_karar_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1::uuid AND ag_statusu = 'Geçici Askıda' RETURNING kimlik`, [k.nesne_kimligi, onceki])).rowCount) return;
  await askiIsKararlariniKapat(c, k.nesne_kimligi); // DNT-172: askı kalktı, iş kararları gerekmez
  const gerekce = ((await c.query(`SELECT gerekce FROM is_karti_adim WHERE is_ref = $1 ORDER BY kimlik DESC LIMIT 1`, [k.kimlik])).rows[0]?.gerekce as string | null) ?? '';
  await izYaz(c, { aktor: yapan, eylem: 'Acil Geçici Askı Teyit Edilmedi', nesneTuru: 'Kuruluş', nesneKimligi: k.nesne_kimligi, eski: { ag: 'Geçici Askıda' }, yeni: { ag: onceki }, gerekce: gerekce || undefined, sonuc: 'Başarılı' });
  await cozumOrtaginaBildir(c, k.nesne_kimligi, 'BLD-105', 'Statü Kararı', { tarih: gunAy(new Date()), statü: onceki, gerekçe: gerekce || 'Acil geçici askı teyit edilmedi.' });
});

/** EKS9-T6 (CEO 21.12.2026, R01): branş yetkinliğini Paydaş Yönetimi Uzmanı önerir ("Onaya Gönder"), Strateji ve Paydaş İlişkileri Direktörü onaylar. */
export const BRANS_ONAYI = 'Branş Yetkinliği Onayı';
export type BransGirdisi = { brans?: string; kapsama?: string; bolge?: string; seviye?: string; deneyim?: number; belgeli?: boolean; uretici?: boolean; muhendislik?: boolean; kisit?: string };
/** YG-308, YG-664: branş listesi, seviye ve ölçüt tavanı; doğrudan kayıtta, öneride ve onayda aynı kural uygulanır. */
export async function bransDenetle(db: Db, id: string, g: BransGirdisi): Promise<{ kod: number; hata: string } | { seviye: string; on: Awaited<ReturnType<typeof yetkinlikOnerisi>> }> {
  if (!g.brans?.trim()) return { kod: 400, hata: 'Branş zorunludur.' };
  { const h = await (await import('./brans.js')).bransHatasi(db, g.brans.trim()); if (h) return { kod: 400, hata: h }; } // YG-664
  if (g.kapsama && !['Bölge', 'Komşu', 'Mobil Ekip', 'Ulusal'].includes(g.kapsama)) return { kod: 400, hata: 'Kapsamayı seçiniz: Bölge, Komşu, Mobil Ekip veya Ulusal.' };
  if (g.seviye && !['Y1', 'Y2', 'Y3', 'Y4'].includes(g.seviye)) return { kod: 400, hata: 'Seviye Y1–Y4 olmalıdır.' };
  const on = await yetkinlikOnerisi(db, id, g.brans.trim(), { deneyim: Number(g.deneyim ?? 0), belgeli: Boolean(g.belgeli), uretici: Boolean(g.uretici), muhendislik: Boolean(g.muhendislik) });
  if (g.seviye && g.seviye > on.seviye) return { kod: 409, hata: `Ölçütler bu branşta en çok ${on.seviye} seviyesini karşılıyor (${on.gerekce}).` };
  return { seviye: g.seviye ?? on.seviye, on };
}
/** Branş yetkinliği satırını yazar (aynı firma, branş, kapsama ve bölgede günceller). */
async function bransYetkinligiYaz(db: Db, id: string, g: BransGirdisi, seviye: string, on: Awaited<ReturnType<typeof yetkinlikOnerisi>>) {
  await db.query(`INSERT INTO brans_yetkinligi (kurulus_ref, ana_brans, kapsama, bolge, yetkinlik_seviyesi, deneyim_yili, belgeli_usta, uretici_klas_yetkisi, muhendislik_kapasitesi, kisit_istisna, onerilen_seviye, oneri_dayanak) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
    ON CONFLICT (kurulus_ref, ana_brans, kapsama, bolge) DO UPDATE SET yetkinlik_seviyesi = EXCLUDED.yetkinlik_seviyesi, deneyim_yili = EXCLUDED.deneyim_yili, belgeli_usta = EXCLUDED.belgeli_usta, uretici_klas_yetkisi = EXCLUDED.uretici_klas_yetkisi, muhendislik_kapasitesi = EXCLUDED.muhendislik_kapasitesi, kisit_istisna = EXCLUDED.kisit_istisna, onerilen_seviye = EXCLUDED.onerilen_seviye, oneri_dayanak = EXCLUDED.oneri_dayanak`,
    [id, g.brans!.trim(), g.kapsama ?? 'Bölge', g.bolge ?? null, seviye, g.deneyim ?? null, Boolean(g.belgeli), Boolean(g.uretici), Boolean(g.muhendislik), g.kisit?.trim() || null, on.seviye, JSON.stringify(on)]);
}
// Onayla: ölçüt tavanı yeniden denetlenir, satır doğrudan kayıttaki gibi yazılır. Reddet: öneri Reddedildi, yetkinlik yazılmaz. İade: hazırlayan düzeltip yeniden gönderir.
kapanisKaydet(BRANS_ONAYI, async (c, k, karar, yapan) => {
  const p = (await c.query(`SELECT * FROM brans_yetkinlik_onerisi WHERE kimlik = $1::uuid`, [k.nesne_kimligi])).rows[0];
  if (p) await bransOnerisiKarari(c, p, karar, yapan, (await c.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k.kimlik])).rows[0]?.durum === 'İade Edildi');
});
/** SDL-M1: branş önerisinin kararı; ayrı onay kartı (eski) ve başvurudaki Firma Karar Önerisi kartının tek onayı aynı kuralı kullanır. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function bransOnerisiKarari(c: PoolClient, p: any, karar: string, yapan: string, iadeEdildi: boolean) {
  if (karar === 'Onayla' && p.durum === 'Onayda') {
    const g: BransGirdisi = { brans: p.ana_brans, kapsama: p.kapsama, bolge: p.bolge ?? undefined, seviye: p.yetkinlik_seviyesi ?? undefined, deneyim: p.deneyim_yili ?? undefined, belgeli: p.belgeli_usta, uretici: p.uretici_klas_yetkisi, muhendislik: p.muhendislik_kapasitesi, kisit: p.kisit_istisna ?? undefined };
    const d = await bransDenetle(c, p.kurulus_ref, g);
    if ('hata' in d) throw Object.assign(new Error(d.hata), { statusCode: d.kod });
    await bransYetkinligiYaz(c, p.kurulus_ref, g, d.seviye, d.on);
    await c.query(`UPDATE brans_yetkinlik_onerisi SET durum = 'Onaylandı', yetkinlik_seviyesi = $2, karar_veren_ref = $3, karar_zamani = now() WHERE kimlik = $1`, [p.kimlik, d.seviye, yapan]);
  } else if (karar === 'Reddet') await c.query(`UPDATE brans_yetkinlik_onerisi SET durum = 'Reddedildi', karar_veren_ref = $2, karar_zamani = now() WHERE kimlik = $1 AND durum IN ('Onayda', 'İade Edildi')`, [p.kimlik, yapan]);
  else if (karar === 'Gerekçeyle İade Et' && iadeEdildi) await c.query(`UPDATE brans_yetkinlik_onerisi SET durum = 'İade Edildi' WHERE kimlik = $1 AND durum = 'Onayda'`, [p.kimlik]);
  else if (karar === 'Yeniden Gönder') await c.query(`UPDATE brans_yetkinlik_onerisi SET durum = 'Onayda' WHERE kimlik = $1 AND durum = 'İade Edildi'`, [p.kimlik]);
}

export type StatuGirdisi = { asama?: string; ag?: string; risk?: string; gerekce?: string; pasifNedeni?: string; kanit?: string; acikDosyaPlani?: string; kosulSonTarih?: string };
const STATU_ONERISI = 'Firma Statü Önerisi';
/**
 * YG-357…361 (K-178, K-228): firma statü kararını uygular; Direktörün ekranındaki karar (POST /firma/:id/statu) ve EKS9-K1 statü önerisi kartının onayı ile Firma Karar Önerisi kartının ağa kabul onayı (EKS9-K3, firma_ek.ts) aynı kuralları kullanır.
 * kart: karar onay kartında verildi (karar makamı ve görev ayrılığı iş motorunda denetlendi; bekleyen öneri kartı bu sırada kapanmıştır). Hata varsa { kod, hata } döner.
 */
export async function statuKarariUygula(db: Db, id: string, g: StatuGirdisi, a: { kullanici: string; oturum?: string; adres?: string; iliski?: string; kart?: boolean }): Promise<{ kod: number; hata: string } | null> {
  {
    const hata = (kod: number, h: string) => ({ kod, hata: h });
    if (!g.gerekce?.trim()) return hata(400, 'Karar gerekçesi zorunludur.');
    if (g.asama === 'Koşullu Onaylı' && !/^\d{4}-\d{2}-\d{2}$/.test(g.kosulSonTarih ?? '')) return hata(400, 'Koşulların tamamlanması için son tarihi seçiniz.'); // MTN-4 BLD-104K
    if (g.ag === 'Askıda' || g.ag === 'Çıkarıldı') { // YG-360: açık işlerin devri, tamamlatılması veya durdurulması planı
      const acik = (await db.query(`SELECT string_agg(is_emri_no, ', ' ORDER BY is_emri_no) l FROM is_emri WHERE kurulus_ref = $1 AND statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu')`, [id])).rows[0]?.l as string | null;
      if (acik && !g.acikDosyaPlani?.trim()) return hata(400, `Firmanın açık işleri vardır (${acik}); her biri için devir, tamamlatma veya durdurma planını yazmanızı rica ederiz.`);
    }
    // YG-357: Pasif yaptırım değildir; yalnız Aktif firmadan firma talebi veya hareketsizlikle geçilir, Pasif'ten Aktif'e dönülür.
    // YG-359: yaptırım basamakları risk oranında atlanabilir; yaptırımdan daha hafif statüye yükseltme doğrulanmış iyileştirme kanıtı ister.
    const fk = (await db.query(`SELECT ag_statusu, risk_derecesi, kayit_asamasi FROM kurulus WHERE kimlik = $1`, [id])).rows[0] as { ag_statusu: string | null; risk_derecesi: string | null; kayit_asamasi: string } | undefined;
    const mevcut = fk?.ag_statusu;
    // YG-360 (K-178, K-228): kayıtlı firmada ağ statüsü ve risk derecesi değişikliğini Paydaş Yönetimi Uzmanı önerir, Strateji ve Paydaş İlişkileri Direktörü karar verir;
    // geçici askıyı Strateji ve Paydaş İlişkileri Direktörü doğrudan uygular, kalıcı askı ve ağdan çıkarma Direktörün kendi öneri zinciriyle yürür.
    if (!a.kart && fk && ['Onaylı', 'Koşullu Onaylı'].includes(fk.kayit_asamasi) && ((g.ag && g.ag !== mevcut && !['Geçici Askıda', 'Askıda', 'Çıkarıldı'].includes(g.ag)) || (g.risk && g.risk !== fk.risk_derecesi))
      && !(await db.query(`SELECT 1 FROM is_karti WHERE tur = 'Firma Statü Önerisi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount)
      return hata(409, 'Ağ statüsü ve risk derecesi değişikliği Paydaş Yönetimi Uzmanının önerisiyle yapılır; önce önerinin hazırlanmasını rica ederiz.');
    if (!a.kart && (await db.query(`SELECT 1 FROM is_karti WHERE tur = 'Firma Statü Önerisi' AND nesne_kimligi = $1 AND durum = 'Bekliyor' AND hazirlayan_ref = $2`, [id, a.kullanici])).rowCount) // ROL-1: görev ayrılığı
      return hata(403, 'Görev ayrılığı gereği kendi hazırladığınız statü önerisini karara bağlayamazsınız; karar başka bir yetkilidedir.');
    if (g.ag && g.ag !== mevcut) {
      const SIRA = ['Aktif', 'Kısıtlı', 'Geçici Askıda', 'Askıda', 'Çıkarıldı'];
      if (g.ag === 'Pasif') {
        if (mevcut !== 'Aktif') return hata(409, 'Pasif statüsüne yalnız Aktif firmadan geçilmektedir; yaptırım statüsündeki firma için önce yaptırımın sonuçlanmasını rica ederiz.');
        if (!['Firma Talebi', 'Hareketsizlik'].includes(g.pasifNedeni ?? '')) return hata(400, 'Pasif nedenini seçiniz: Firma Talebi veya Hareketsizlik.');
      } else if (mevcut && mevcut !== 'Pasif' && SIRA.indexOf(g.ag) >= 0 && SIRA.indexOf(mevcut) > 0 && SIRA.indexOf(g.ag) < SIRA.indexOf(mevcut)) {
        if (mevcut === 'Çıkarıldı') return hata(409, 'Ağdan çıkarılan firma yeniden aday kaydıyla başvurur.');
        if (!g.kanit || !UUID.test(g.kanit) || !(await db.query(`SELECT 1 FROM belge WHERE kimlik = $1 AND bag_turu = 'Kuruluş' AND bag_kimligi = $2`, [g.kanit, id])).rowCount) return hata(409, 'Statü yükseltmesi için firmaya yüklenmiş ve doğrulanmış iyileştirme kanıtını seçiniz.');
      }
    }
    // YG-361: kayıt aşaması doğrulanmadan (İncelemede) Onaylı veya Koşullu Onaylı yapılamaz.
    if ((g.asama === 'Onaylı' || g.asama === 'Koşullu Onaylı')) {
      const as = (await db.query(`SELECT kayit_asamasi FROM kurulus WHERE kimlik = $1`, [id])).rows[0]?.kayit_asamasi as string | undefined;
      if (as && !['İncelemede', 'Onaylı', 'Koşullu Onaylı'].includes(as)) return hata(409, 'Onay için önce firma belgelerinin doğrulanıp kaydın İncelemede aşamasına alınmasını rica ederiz.');
    }
    // YG-361: açık Emniyet işaretli uygunsuzluğu olan firmaya Tercihli risk derecesi verilmez.
    if (g.risk === 'Tercihli' && (await db.query(`SELECT 1 FROM uygunsuzluk WHERE sorumlu_firma_ref = $1 AND emniyet_isareti AND statu NOT IN ('Kapalı', 'Geçersiz') LIMIT 1`, [id])).rowCount) return hata(409, 'Açık emniyet uygunsuzluğu kapanmadan firmaya Tercihli risk derecesi verilmesi mümkün değildir; önce uygunsuzluğun kapanmasını rica ederiz.');
    // YG-1659, K-178: Koşullu Onaylı ve Reddedildi önerisinde Hukuk ve Uyum görüşü alınır; bağlayıcı değildir, kademe sayılmaz.
    if ((g.asama === 'Koşullu Onaylı' || g.asama === 'Reddedildi') && !(await db.query(`UPDATE firma_hukuk_gorusu SET durum = 'Kullanıldı' WHERE kurulus_ref = $1 AND oneri = $2 AND durum = 'Verildi' RETURNING kimlik`, [id, g.asama])).rowCount) return hata(409, 'Hukuk ve Uyum görüşü bekleniyor.');
    if (!a.kart && (g.ag === 'Askıda' || g.ag === 'Çıkarıldı') && !(await db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol r ON r.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND r.rol_adi = 'Strateji ve Paydaş İlişkileri Direktörü'` /* DNT14-2: kapalı atama sayılmaz, yürürlükteki vekâlet sayılır */, [a.kullanici])).rowCount) return hata(403, 'Kalıcı askı ve ağdan çıkarma Direktör kararıdır.');
    if (g.asama === 'Onaylı' || g.asama === 'Koşullu Onaylı') await (await import('./uyum.js')).uyumOlay(db, 'firma_kabulu', 'Kuruluş', id); // YG-1546
    const r = await db.query(`UPDATE kurulus SET kayit_asamasi = coalesce($2, kayit_asamasi), ag_statusu = coalesce($3, ag_statusu), risk_derecesi = coalesce($4, risk_derecesi), kabul_karar_zamani = CASE WHEN $2::text IS NOT NULL THEN now() ELSE kabul_karar_zamani END, sonraki_gozden_gecirme_tarihi = CASE WHEN $2::text IS NOT NULL OR $3::text IS NOT NULL OR $4::text IS NOT NULL THEN NULL ELSE sonraki_gozden_gecirme_tarihi END, son_statu_karar_zamani = CASE WHEN $2::text IS NOT NULL OR $3::text IS NOT NULL OR $4::text IS NOT NULL THEN now() ELSE son_statu_karar_zamani END, guncelleme_zamani = now() WHERE kimlik = $1 RETURNING kimlik` /* YG-1816: her karar tarihi yeniler */, [id, g.asama ?? null, g.ag ?? null, g.risk ?? null]);
    if (!r.rowCount) return hata(404, 'Kayıt bulunamadı veya erişim yetkiniz yok.');
    if (g.ag && g.ag !== mevcut) await db.query(`UPDATE kurulus SET pasif_nedeni = $2, son_iyilestirme_kaniti_ref = coalesce($3, son_iyilestirme_kaniti_ref) WHERE kimlik = $1`, [id, g.ag === 'Pasif' ? g.pasifNedeni : null, g.kanit && UUID.test(g.kanit) ? g.kanit : null]); // YG-357, YG-359
    if (g.ag === 'Geçici Askıda') await (await import('./firma_ek.js')).askiIsKararlariAc(db, id); // YG-1660: her açık iş için ayrı karar
    if (mevcut === 'Geçici Askıda' && (g.ag === 'Aktif' || g.ag === 'Kısıtlı')) await askiIsKararlariniKapat(db, id); // DNT-172
    { // MTN-4 (CEO 26.11.2026): Çözüm Ortağı yaşam döngüsü bildirimleri (portal + e-posta); kabul kararında BLD-104/104K/104R, yalnız statü değişiminde BLD-105, geçici askıda BLD-106.
      const f = (await db.query(`SELECT ticari_unvan, kayit_rolleri, (SELECT string_agg(DISTINCT kapsama, ', ') FROM brans_yetkinligi WHERE kurulus_ref = $1) kapsama FROM kurulus WHERE kimlik = $1`, [id])).rows[0];
      const alicilar = (await db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [id])).rows.map((r) => r.kullanici_ref as string);
      if (f?.kayit_rolleri?.includes('Çözüm Ortağı') && alicilar.length) {
        const bugun = new Date(); const itiraz = gunAy(new Date(bugun.getTime() + 15 * 86_400_000)); const gerekce = g.gerekce!.trim();
        const gonder = async (kod: string, baslik: string, alanlar: Record<string, string>) => bildir(db, { olay: `${kod.toLowerCase()}:${id}:${bugun.toISOString().slice(0, 16)}`, kullanicilar: alicilar, baslik: `${f.ticari_unvan} · ${baslik}`, ozet: await metinGetir(db, kod, 'tr', { Firma: f.ticari_unvan, ...alanlar }), eposta: true });
        if (g.asama === 'Onaylı') await gonder('BLD-104', 'Ağa Kabul', { kapsama: f.kapsama ?? '—' });
        else if (g.asama === 'Koşullu Onaylı') await gonder('BLD-104K', 'Ağa Koşullu Kabul', { koşullar: gerekce, 'son tarih': gunAy(g.kosulSonTarih!), 'itiraz son tarihi': itiraz });
        else if (g.asama === 'Reddedildi') await gonder('BLD-104R', 'Başvuru Sonucu', { gerekçe: gerekce, 'itiraz son tarihi': itiraz });
        else if (g.ag === 'Geçici Askıda' && g.ag !== mevcut) await gonder('BLD-106', 'Geçici Askı', { tarih: gunAy(bugun), gerekçe: gerekce });
        else if (g.ag && g.ag !== mevcut) await gonder('BLD-105', 'Statü Kararı', { tarih: gunAy(bugun), statü: g.ag, gerekçe: gerekce });
      }
    }
    if ((g.ag === 'Askıda' || g.ag === 'Çıkarıldı') && g.ag !== mevcut) { // YG-360: CEO ve GMY'ye bilgi
      const un = (await db.query(`SELECT ticari_unvan FROM kurulus WHERE kimlik = $1`, [id])).rows[0]?.ticari_unvan;
      const kisiler = [...await rolSahipleri(db, await rolId(db, 'CEO')), ...await rolSahipleri(db, await rolId(db, 'Genel Müdür Yardımcısı'))];
      await bildir(db, { olay: `firma-yaptirim:${id}:${g.ag}`, kullanicilar: kisiler, baslik: `${un} · ${g.ag === 'Askıda' ? 'Kalıcı Askı' : 'Ağdan Çıkarma'} Kararı (Bilgi)`, ozet: `Gerekçe: ${g.gerekce!.trim()}${g.acikDosyaPlani?.trim() ? ` · Açık dosya planı: ${g.acikDosyaPlani.trim()}` : ''}`.slice(0, 1000), oncelik: 'Yüksek' });
    }
    await kartKapat(db, 'Firma Statü Önerisi', id); // YG-360
    await izYaz(db, { aktor: a.kullanici, oturum: a.oturum, eylem: 'Firma Statü Kararı', nesneTuru: 'Kuruluş', nesneKimligi: id, yeni: g, gerekce: g.gerekce, sonuc: 'Başarılı', adres: a.adres, iliski: a.iliski });
    return null;
  }
}
// EKS9-K1 (CEO 21.12.2026): statü önerisi karar makamına onay kartıyla gider; kararı kartı taşıyan verir (Strateji ve Paydaş İlişkileri Direktörü veya ikiz görevde
// Genel Müdür Yardımcısı). Onayla: öneri, Direktörün ekranındaki kararla aynı kurallarla uygulanır. Reddet: statü değişmez.
kapanisKaydet(STATU_ONERISI, async (c, k, karar, yapan) => {
  if (karar !== 'Onayla' || !k.nesne_kimligi) return;
  const iz = (await c.query(`SELECT yeni_deger, gerekce FROM denetim_izi WHERE eylem = $2 AND nesne_kimligi = $1 ORDER BY kimlik DESC LIMIT 1`, [k.nesne_kimligi, STATU_ONERISI])).rows[0] as { yeni_deger: StatuGirdisi | null; gerekce: string | null } | undefined;
  if (!iz?.yeni_deger) throw Object.assign(new Error('Statü önerisinin kaydı bulunamadı; öneriyi reddedip yeniden hazırlanmasını rica ederiz.'), { statusCode: 409 });
  const g: StatuGirdisi = { ...iz.yeni_deger, gerekce: iz.gerekce ?? undefined };
  const h = await statuKarariUygula(c, k.nesne_kimligi, g, { kullanici: yapan, kart: true });
  if (h) throw Object.assign(new Error(h.hata), { statusCode: h.kod });
});

kapanisKaydet('Firma Hukuk Görüşü', async (c, k, karar, yapan) => {
  if (karar !== 'Onayla' && karar !== 'Reddet') return;
  await c.query(`UPDATE firma_hukuk_gorusu SET durum = 'Verildi', gorus = $2, veren_ref = $3, gorus_zamani = now() WHERE kimlik = $1 AND durum = 'Bekliyor'`, [k.nesne_kimligi, karar === 'Onayla' ? 'Uygun' : 'Uygun Görülmedi', yapan]);
});

kapanisKaydet('İş Emri', async (c, k, karar) => {
  const e = (await c.query(`SELECT * FROM is_emri WHERE kimlik = $1`, [k.nesne_kimligi])).rows[0];
  if (!e) return;
  if (karar === 'Onayla' && e.is_emri_turu === 'KN') { // YG-323, YG-1597: onaylanan keşif iş emri firmaya gönderime hazırlanır
    await c.query(`UPDATE is_emri SET statu = 'Taslak', guncelleme_zamani = now() WHERE kimlik = $1`, [e.kimlik]);
    await kesifIsEmriniGonder(c, e); // F2b: onaylanan keşif iş emri firmaya kendiliğinden gider (eski: Dosya Sorumlusuna Firmaya Gönder görevi)
  } else if (karar === 'Onayla') await yayimla(c, e);
  else if (karar === 'Reddet') await c.query(`UPDATE is_emri SET statu = 'İptal', guncelleme_zamani = now() WHERE kimlik = $1`, [e.kimlik]);
  // DNT-138: önceki onay kademesine iadede iş emri İç Onayda kalır; yalnız hazırlayana iadede taslağa döner, hazırlayan "Yeniden Gönder" deyince yeniden İç Onayda olur.
  else if (karar === 'Gerekçeyle İade Et' && (await c.query(`SELECT durum FROM is_karti WHERE kimlik = $1`, [k.kimlik])).rows[0]?.durum === 'İade Edildi') await c.query(`UPDATE is_emri SET statu = 'Taslak', guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'İç Onayda'`, [e.kimlik]);
  else if (karar === 'Yeniden Gönder') await c.query(`UPDATE is_emri SET statu = 'İç Onayda', guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Taslak'`, [e.kimlik]);
});

/** YG-071, YG-378: ilerleme doğrulanmış miktar ÷ onaylı miktar; elle girilemez, iyimser yuvarlanmaz (aşağı). İLR-A (CEO 31.12.2026, T3-113): kalem oranları
 * iş emri tutarıyla ağırlıklandırılır; ortak hesap ilerleme_hesap.ts (farklı birimler artık ham toplanmaz). */
async function ilerlemeHesapla(c: Db, dosya: string) {
  const y = await (await import('./ilerleme_hesap.js')).fizikselIlerleme(c, { dosya });
  await dosyaAlanYaz(c, dosya, { ilerleme_yuzdesi: y });
  return y;
}

// Firma kanıtını kendi iş emrine bağlar; LGM kullanıcısı dosya erişimiyle görür.
belgeBagiKaydet('İş Emri', async (db, k, id) => {
  if (!UUID.test(id)) return 'yok';
  const e = (await db.query(`SELECT kurulus_ref, dosya_ref FROM is_emri WHERE kimlik = $1`, [id])).rows[0];
  if (!e) return 'yok';
  if ((await db.query(`SELECT 1 FROM kurulus_kullanici WHERE kullanici_ref = $1 AND kurulus_ref = $2`, [k, e.kurulus_ref])).rowCount) return 'tamam';
  return (await dosyaErisimi(db, k, e.dosya_ref)) ? 'tamam' : 'yetkisiz';
});

/** F4 (CEO 26.12.2026): ön koşulu eksik onarım iş emrinde Teknik Müdüre düşen kart (yalnız eksik varsa açılır). */
export const ISE_BASLAMA = 'İşe Başlama Kontrolü';
/** DNT-23: firma faturası bu hakediş durumlarında girilir (POST /firma-portal/hakedis/:id/fatura ile aynı koşul). */
const FATURA_GIRILIR = ['Doğrulama Bekliyor', 'Doğrulandı'];

/** F4 (CEO 26.12.2026): POST /dosya/:id/is-emri ile aynı işlevin iç çağrısı (yönlendirmeler kurulunca dolar). Yanıt kodu ve gövdesi döner. */
type IsEmriIcCagri = (c: PoolClient, kullanici: string, dosya: string, govde: Record<string, unknown>) => Promise<{ kod: number; govde: Record<string, unknown> }>;
/** U2-007 (K37): iç çağrı havuza göre kayıtlı (ic_cagri.ts); isteğin sunucu örneğinin işlevi çağrılır (öz denetimin kapanan sunucusu ana uygulamanın yerine geçmez). */
export const isEmriIcCagri: IsEmriIcCagri = async (c, kullanici, dosya, govde) => { const f = icCagri<IsEmriIcCagri>('isEmri'); return f ? f(c, kullanici, dosya, govde) : { kod: 500, govde: { hata: 'İş emri kendiliğinden açılamadı.' } }; };
export function firmaYollari(s: FastifyInstance, b: Baglam) {
  portalAdresi = b.webAdresi;
  const oturumlu = { preHandler: tamOturumGerekli(b) };
  const yok = (y: FastifyReply) => y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
  const islem = async <T>(f: (c: PoolClient) => Promise<T>) => { const c = await b.db.connect(); try { await c.query('BEGIN'); const r = await f(c); await c.query('COMMIT'); return r; } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); } };
  /** F4: işlem içinden çağrılınca (PoolClient) kayıt noktasıyla, havuzla çağrılınca kendi işlemiyle yürür. */
  const islemDb = async <T>(db: Pool | PoolClient, f: (c: PoolClient) => Promise<T>) => { if (!('release' in db)) return islem(f); const c = db as PoolClient; await c.query('SAVEPOINT f4_is_emri'); try { const r = await f(c); await c.query('RELEASE SAVEPOINT f4_is_emri'); return r; } catch (e) { await c.query('ROLLBACK TO SAVEPOINT f4_is_emri'); throw e; } };
  const firmam = async (k: string) => (await b.db.query(`SELECT kurulus_ref FROM kurulus_kullanici WHERE kullanici_ref = $1 LIMIT 1`, [k])).rows[0]?.kurulus_ref as string | undefined;

  // YG-009, YG-345: sicil no LGM-SC-NNNNN; başvuruda verilir, ayrı numara yok. Vergi no mükerrerlik anahtarı.
  /** KYR-1 (CEO 15.12.2026): ek kayıt rolleri sicil yetkilisince güncellenir; ana rol değişmez. Ek Tesis rolü verilince tesis yoksa tek yerleşkeli tesis açılır. */
  s.post('/firma/:id/kayit-rolleri', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { ekRoller?: string[] };
    if (!/^[0-9a-f-]{36}$/i.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı.' });
    const f = (await b.db.query(`SELECT kimlik, ticari_unvan, kayit_rolu, ek_kayit_rolleri, il, ilce FROM kurulus WHERE kimlik = $1`, [id])).rows[0]; if (!f) return y.code(404).send({ hata: 'Kayıt bulunamadı.' });
    const ek = ekRolDenetle(f.kayit_rolu, g.ekRoller); if (ek === null) return y.code(400).send({ hata: 'Ek rolleri Çözüm Ortağı, Tedarikçi veya Tesis arasından, ana rolden farklı olarak seçiniz.' });
    for (const r of (f.ek_kayit_rolleri as string[]).filter((x) => !ek.includes(x))) { const acik = await ekRolAcikIs(b.db, id, r); if (acik) return y.code(409).send({ hata: `${r} rolü kaldırılamaz: ${acik} Açık iş kapanınca yeniden deneyiniz.` }); } // DNT-Ö2
    await b.db.query(`UPDATE kurulus SET ek_kayit_rolleri = $2 WHERE kimlik = $1`, [id, ek]);
    if (ek.includes('Tesis') && !(await b.db.query(`SELECT 1 FROM firma_tesisi WHERE kurulus_ref = $1 LIMIT 1`, [id])).rowCount) await (await import('./firma_tesis.js')).tesisEkle(b.db as never, id, { ad: f.ticari_unvan, il: f.il ?? null, ilce: f.ilce ?? null }, o.kullanici);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firma Kayıt Rolleri Güncellendi', nesneTuru: 'Kuruluş', nesneKimligi: id, eski: { ekRoller: f.ek_kayit_rolleri }, yeni: { ekRoller: ek }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kayitRolleri: [f.kayit_rolu, ...ek] };
  });
  // MC-9: yurt dışında yerleşik firma işareti; Türkiye'deki işte hakedişi sorumlu sıfatıyla KDV (KDV-2) beyanı gerektirir.
  s.post('/firma/:id/yurt-disi', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { yurtDisi } = (i.body ?? {}) as { yurtDisi?: boolean };
    if (!/^[0-9a-f-]{36}$/i.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı.' });
    if (typeof yurtDisi !== 'boolean') return y.code(400).send({ hata: 'Yurt dışı bilgisini seçiniz.' });
    const r = await b.db.query(`UPDATE kurulus k SET yurt_disi_firma = $2 FROM kurulus e WHERE k.kimlik = $1 AND e.kimlik = k.kimlik RETURNING e.yurt_disi_firma eski`, [id, yurtDisi]); if (!r.rowCount) return y.code(404).send({ hata: 'Kayıt bulunamadı.' });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firma Yurt Dışı Bilgisi', nesneTuru: 'Kuruluş', nesneKimligi: id, eski: { yurtDisi: r.rows[0].eski }, yeni: { yurtDisi }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { yurtDisi };
  });
  s.get('/firma/sicil', { preHandler: izinlerdenBiriGerekli(b, SICIL_OKUMA) }, async (i) => (await b.db.query(`SELECT kimlik, sicil_no, ticari_unvan, kayit_rolu, kayit_rolleri, yurt_disi_firma, kayit_asamasi, ag_statusu, coalesce(guncelleme_zamani, olusturma_zamani) < now() - interval '12 months' AS uzun_sure_guncellenmemis /* YG-1649 */ FROM kurulus WHERE test_ayiklama IS DISTINCT FROM 'Ayıklandı' AND CASE WHEN $2 THEN (ag_statusu IN ('Çıkarıldı', 'Pasif') OR kayit_asamasi = 'Reddedildi') ELSE ($1 OR kayit_asamasi <> 'Aday') END ORDER BY ticari_unvan LIMIT 1000`, [(i.query as { aday?: string }).aday === '1', (i.query as { arsiv?: string }).arsiv === '1'])).rows); // ANV-1: aday havuzu ayrı gösterilir; YG-356: Arşiv, kapanmış kayıtların görünümüdür
  s.post('/firma', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const g = (i.body ?? {}) as { unvan?: string; vergiNo?: string; mersis?: string; rol?: string; ekRoller?: string[]; eposta?: string; telefon?: string; il?: string; ilce?: string };
    if (!g.unvan?.trim()) return y.code(400).send({ hata: 'Ticari unvan zorunludur.' });
    const mersis = g.mersis?.replace(/\s/g, '') || null; const tel = g.telefon?.replace(/[\s()-]/g, '') || null;
    if (mersis && !/^\d{16}$/.test(mersis)) return y.code(400).send({ hata: 'MERSİS numarası 16 haneli olmalıdır.' });
    if (!KAYIT_ROLLERI.includes(g.rol ?? '')) return y.code(400).send({ hata: 'Kayıt rolünü seçiniz.' });
    const ekRoller = ekRolDenetle(g.rol!, g.ekRoller); if (ekRoller === null) return y.code(400).send({ hata: 'Ek rolleri Çözüm Ortağı, Tedarikçi veya Tesis arasından, ana rolden farklı olarak seçiniz.' }); // KYR-1
    if (g.vergiNo && !firmaVergiNoGecerli(g.vergiNo)) return y.code(400).send({ hata: 'Vergi No / TC Kimlik No geçerli değil: 10 haneli vergi numarası veya şahıs işletmesinde 11 haneli TC Kimlik No yazınız.', eksik: ['Vergi No / TC Kimlik No (Şahıs İşletmesi)'] });
    return islem(async (c) => {
      if (g.vergiNo && (await c.query(`SELECT 1 FROM kurulus WHERE vergi_no = $1`, [g.vergiNo])).rowCount) throw Object.assign(new Error('Bu vergi numarasıyla kayıt vardır.'), { statusCode: 409 });
      if (mersis && (await c.query(`SELECT 1 FROM kurulus WHERE mersis_no = $1`, [mersis])).rowCount) throw Object.assign(new Error('Bu MERSİS numarasıyla kayıt vardır.'), { statusCode: 409 }); // YG-345
      const no = `LGM-SC-${String(await sayac(c, 'sicil')).padStart(5, '0')}`;
      const r = (await c.query(`INSERT INTO kurulus (sicil_no, ticari_unvan, vergi_no, kayit_rolu, kurumsal_eposta, kurumsal_telefon, il, ilce, olusturan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING kimlik`, [no, unvanTurkce(g.unvan!.trim()), g.vergiNo ?? null, g.rol, g.eposta ?? null, g.telefon ?? null, g.il ?? null, g.ilce ?? null, o.kullanici])).rows[0];
      if (mersis) await c.query(`UPDATE kurulus SET mersis_no = $2 WHERE kimlik = $1`, [r.kimlik, mersis]);
      if (ekRoller.length) await c.query(`UPDATE kurulus SET ek_kayit_rolleri = $2 WHERE kimlik = $1`, [r.kimlik, ekRoller]); // KYR-1
      // YG-345: aynı telefon veya aynı (sadeleştirilmiş) unvan benzerlik sayılır; otomatik birleştirilmez, Sicil biriminin mükerrer kararına düşer.
      const benzer = (await c.query(`SELECT kimlik FROM kurulus WHERE kimlik <> $1 AND (($2::text IS NOT NULL AND regexp_replace(kurumsal_telefon, '[\s()-]', '', 'g') = $2) OR regexp_replace(lower(ticari_unvan), '[^a-z0-9çğıöşü]', '', 'g') = regexp_replace(lower($3), '[^a-z0-9çğıöşü]', '', 'g'))`, [r.kimlik, tel, g.unvan!.trim()])).rows.map((x) => x.kimlik as string);
      if (benzer.length) { const grup = (await c.query(`SELECT mukerrer_grubu FROM kurulus WHERE kimlik = ANY($1::uuid[]) AND mukerrer_grubu IS NOT NULL LIMIT 1`, [benzer])).rows[0]?.mukerrer_grubu ?? `Kayıt ${no}`; await c.query(`UPDATE kurulus SET mukerrer_grubu = $2, mukerrer_karari = 'Karar bekliyor' WHERE kimlik = ANY($1::uuid[]) AND coalesce(mukerrer_karari, '') <> 'Ayrı Kayıt'`, [[r.kimlik, ...benzer], grup]); }
      if (g.rol === 'Tesis' || ekRoller.includes('Tesis')) await (await import('./firma_tesis.js')).tesisEkle(c, r.kimlik, { ad: g.unvan!, il: g.il ?? null, ilce: g.ilce ?? null }, o.kullanici); // TSK-1: tek yerleşkeli tesis T01
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firma Kaydı', nesneTuru: 'Kuruluş', nesneKimligi: r.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: r.kimlik, sicilNo: no, benzerKayit: benzer.length };
    });
  });

  // YG-360, YG-361, YG-362: statü kararını Paydaş Yönetimi Uzmanı hazırlar, Paydaş Yönetimi Uzmanı verir. Kalıcı askı ve çıkarma Direktörde.
  // YG-1651: başvuru ön incelemesinde Teknik Müdürlük ve İSG görüşü istenir; görüş Uygun / Koşullu / Uygun Değil, onay kademesi değildir.
  const BIRIM_ROL: Record<string, string> = { 'Teknik Müdürlük': 'Teknik Müdür', 'İSG': 'Risk Uzmanı' };
  const rolde = async (k: string, r: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = $2`, [k, r])).rowCount);
  s.post('/firma/:id/birim-gorusu', { preHandler: izinGerekli(b, 'firma.kayit') /* EKS9-T5: görüşleri öneriyi hazırlayan Uzman toplar (R01) */ }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { birim } = (i.body ?? {}) as { birim?: string };
    if (!UUID.test(id)) return yok(y);
    if (!BIRIM_ROL[birim ?? '']) return y.code(400).send({ hata: 'Görüş istenecek birimi seçiniz: Teknik Müdürlük veya İSG.' });
    const u = (await b.db.query(`SELECT ticari_unvan, kayit_asamasi FROM kurulus WHERE kimlik = $1`, [id])).rows[0]; if (!u) return yok(y);
    if (!['Başvuru', 'İncelemede'].includes(u.kayit_asamasi)) return y.code(409).send({ hata: 'Birim görüşü başvuru ön incelemesinde istenir.' });
    if ((await b.db.query(`SELECT 1 FROM firma_birim_gorusu WHERE kurulus_ref = $1 AND birim = $2 AND sonuc IS NULL`, [id, birim])).rowCount) return y.code(409).send({ hata: 'Bu birimden bekleyen görüş vardır.' });
    const r = (await b.db.query(`INSERT INTO firma_birim_gorusu (kurulus_ref, birim, isteyen_ref) VALUES ($1,$2,$3) RETURNING kimlik`, [id, birim, o.kullanici])).rows[0];
    await kartAc(b.db, { tur: 'Firma Başvurusu Birim Görüşü', kategori: 'gorev', baslik: `${u.ticari_unvan} · ${birim} Görüşü`, ozet: birim === 'İSG' ? 'İSG ve çevre yönünden görüşünüzü gönderiniz.' : 'Teknik yetkinlik, personel, tesis ve ekipman yönünden görüşünüzü gönderiniz.', sahipRol: await rolId(b.db, BIRIM_ROL[birim!]!), nesneTuru: 'Firma Birim Görüşü', nesneKimligi: r.kimlik });
    return { kimlik: r.kimlik };
  });
  s.get('/firma-birim-gorusu/bekleyen', oturumlu, async (i) => {
    const o = i.oturum!; const birimler = []; for (const [bi, ro] of Object.entries(BIRIM_ROL)) if (await rolde(o.kullanici, ro)) birimler.push(bi);
    if (!birimler.length) return [];
    return (await b.db.query(`SELECT g.kimlik, g.birim, k.ticari_unvan, array_to_string(k.kayit_rolleri, ' + ') kayit_rolu, h.ad_soyad isteyen FROM firma_birim_gorusu g JOIN kurulus k ON k.kimlik = g.kurulus_ref JOIN kullanici_hesabi h ON h.kimlik = g.isteyen_ref WHERE g.sonuc IS NULL AND g.birim = ANY($1) ORDER BY g.istem_zamani`, [birimler])).rows;
  });
  s.post('/firma-birim-gorusu/:id/gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { sonuc?: string; not?: string };
    if (!UUID.test(id)) return yok(y);
    const k = (await b.db.query(`SELECT g.*, u.ticari_unvan FROM firma_birim_gorusu g JOIN kurulus u ON u.kimlik = g.kurulus_ref WHERE g.kimlik = $1 AND g.sonuc IS NULL`, [id])).rows[0];
    if (!k || !(await rolde(o.kullanici, BIRIM_ROL[k.birim]!))) return yok(y);
    if (!['Uygun', 'Koşullu', 'Uygun Değil'].includes(g.sonuc ?? '')) return y.code(400).send({ hata: 'Görüşü (Uygun, Koşullu, Uygun Değil) seçiniz.' });
    if (g.sonuc !== 'Uygun' && !g.not?.trim()) return y.code(400).send({ hata: 'Koşullu ve Uygun Değil görüşte gerekçe zorunludur.' });
    await b.db.query(`UPDATE firma_birim_gorusu SET sonuc = $2, gorus_notu = $3, veren_ref = $4, gorus_zamani = now() WHERE kimlik = $1`, [id, g.sonuc, g.not?.trim() || null, o.kullanici]);
    await kartKapat(b.db, 'Firma Başvurusu Birim Görüşü', id);
    await (await import('./bildirim.js')).bildir(b.db, { olay: `birim-gorus:${id}`, kullanicilar: [k.isteyen_ref], baslik: `${k.ticari_unvan} · ${k.birim} Görüşü: ${g.sonuc}`, ozet: g.not?.trim() || undefined });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Birim Görüşü Gönderildi', nesneTuru: 'Kuruluş', nesneKimligi: k.kurulus_ref, yeni: { birim: k.birim, sonuc: g.sonuc }, gerekce: g.not?.trim() || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { sonuc: g.sonuc };
  });
  s.get('/firma/:id/birim-gorusleri', { preHandler: izinlerdenBiriGerekli(b, SICIL_OKUMA) }, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id)) return yok(y);
    return (await b.db.query(`SELECT birim, sonuc, gorus_notu, istem_zamani, gorus_zamani FROM firma_birim_gorusu WHERE kurulus_ref = $1 ORDER BY istem_zamani DESC`, [id])).rows;
  });
  // YG-1650, YG-1651: Sahte Belge veya Yanıltıcı Beyan Şüphesi; Paydaş Yönetimi Uzmanı ve Müdürüne Kritik (acil, sayaçsız) kart; başvuru Reddedildi önerisiyle üst kademeye arz edilir.
  s.post('/firma/:id/sahte-belge-suphesi', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { aciklama } = (i.body ?? {}) as { aciklama?: string };
    if (!UUID.test(id)) return yok(y);
    if (!aciklama?.trim()) return y.code(400).send({ hata: 'Şüphenin nedenini yazmanızı rica ederiz.' });
    const u = (await b.db.query(`SELECT ticari_unvan FROM kurulus WHERE kimlik = $1`, [id])).rows[0]; if (!u) return yok(y);
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Sahte Belge Şüphesi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu firma için açık şüphe kaydı vardır.' });
    const my = await rolId(b.db, 'Paydaş Yönetimi Uzmanı'); const { rolSahipleri: rs } = await import('./makam.js');
    const hedef = (await rs(b.db, my)).length ? my : await rolId(b.db, 'Paydaş Yönetimi Uzmanı');
    await kartAc(b.db, { tur: 'Sahte Belge Şüphesi', kategori: 'islem', oncelik: 'Kritik', baslik: `${u.ticari_unvan} · Sahte Belge veya Yanıltıcı Beyan Şüphesi`, ozet: `${aciklama.trim().slice(0, 250)} · Başvuru Reddedildi önerisiyle üst kademeye arz edilir.`, sahipRol: hedef, nesneTuru: 'Kuruluş', nesneKimligi: id });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Sahte Belge Şüphesi', nesneTuru: 'Kuruluş', nesneKimligi: id, gerekce: aciklama.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-1697 (A51-S1): Hukuk, Risk ve Uyum Direktörü bekleyen görüşleri görür ve "Görüşü Gönder" ile talep eden role iletir.
  const hudMu = async (k: string) => Boolean((await b.db.query(`SELECT 1 FROM ${ETKIN_ROL_ATAMASI} a JOIN rol x ON x.kimlik = a.rol_ref WHERE a.kullanici_ref = $1 AND a.atama_durumu = 'Aktif' AND x.rol_adi = 'Hukuk, Risk ve Uyum Direktörü'`, [k])).rowCount);
  s.get('/firma-hukuk-gorusu/bekleyen', oturumlu, async (i, y) => {
    if (!(await hudMu(i.oturum!.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    return (await b.db.query(`SELECT g.kimlik, k.ticari_unvan, g.oneri, h.ad_soyad isteyen, g.olusturma_zamani FROM firma_hukuk_gorusu g JOIN kurulus k ON k.kimlik = g.kurulus_ref JOIN kullanici_hesabi h ON h.kimlik = g.isteyen_ref WHERE g.durum = 'Bekliyor' ORDER BY g.olusturma_zamani`)).rows;
  });
  s.post('/firma-hukuk-gorusu/:id/gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { gorus?: string; not?: string };
    if (!UUID.test(id) || !(await hudMu(o.kullanici))) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    if (!['Uygun', 'Koşullu', 'Uygun Değil'].includes(g.gorus ?? '')) return y.code(400).send({ hata: 'Görüşü (Uygun, Koşullu, Uygun Değil) seçiniz.' });
    if (g.gorus !== 'Uygun' && !g.not?.trim()) return y.code(400).send({ hata: 'Koşullu ve Uygun Değil görüşte gerekçe zorunludur.' });
    const r = (await b.db.query(`UPDATE firma_hukuk_gorusu SET durum = 'Verildi', gorus = $2, gorus_notu = $3, veren_ref = $4, gorus_zamani = now() WHERE kimlik = $1 AND durum = 'Bekliyor' RETURNING isteyen_ref, kurulus_ref`, [id, g.gorus, g.not?.trim() || null, o.kullanici])).rows[0];
    if (!r) return y.code(404).send({ hata: 'Kayıt bulunamadı veya erişim yetkiniz yok.' });
    await kartKapat(b.db, 'Firma Hukuk Görüşü', id);
    const u = (await b.db.query(`SELECT ticari_unvan FROM kurulus WHERE kimlik = $1`, [r.kurulus_ref])).rows[0];
    await (await import('./bildirim.js')).bildir(b.db, { olay: `hukuk-gorus:${id}`, kullanicilar: [r.isteyen_ref], baslik: `${u?.ticari_unvan ?? 'Firma'} · Hukuk ve Uyum Görüşü: ${g.gorus}`, ozet: g.not?.trim() || undefined });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Hukuk Görüşü Gönderildi', nesneTuru: 'Kuruluş', nesneKimligi: r.kurulus_ref, yeni: { gorus: g.gorus }, gerekce: g.not?.trim() || undefined, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { gorus: g.gorus };
  });
  s.post('/firma/:id/hukuk-gorusu', { preHandler: izinGerekli(b, 'firma.kayit') /* EKS9-T5: görüşleri öneriyi hazırlayan Uzman toplar (R01) */ }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { oneri } = (i.body ?? {}) as { oneri?: string };
    if (!UUID.test(id)) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if (oneri !== 'Koşullu Onaylı' && oneri !== 'Reddedildi') return y.code(400).send({ hata: 'Öneriyi seçmenizi rica ederiz.' });
    const u = (await b.db.query(`SELECT ticari_unvan FROM kurulus WHERE kimlik = $1`, [id])).rows[0];
    if (!u) return y.code(404).send({ hata: 'Kayıt bulunamadı; bilgileri kontrol etmenizi rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM firma_hukuk_gorusu WHERE kurulus_ref = $1 AND oneri = $2 AND durum IN ('Bekliyor', 'Verildi')`, [id, oneri])).rowCount) return y.code(409).send({ hata: 'Bu öneri için açık görüş kaydı bulunmaktadır.' });
    const c = await b.db.connect();
    try {
      await c.query('BEGIN');
      const t = (await c.query(`INSERT INTO firma_hukuk_gorusu (kurulus_ref, oneri, isteyen_ref) VALUES ($1,$2,$3) RETURNING kimlik`, [id, oneri, o.kullanici])).rows[0];
      // YG-1697: görüş onay kademesi değildir; Direktöre "Görüşü Gönder" görevi açılır.
      await kartAc(c, { tur: 'Firma Hukuk Görüşü', kategori: 'gorev', baslik: `${u.ticari_unvan} · Hukuk ve Uyum Görüşü`, ozet: `Öneri: ${oneri}`, sahipRol: await rolId(c, 'Hukuk, Risk ve Uyum Direktörü'), nesneTuru: 'Firma Hukuk Görüşü', nesneKimligi: t.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Hukuk Görüşü İstendi', nesneTuru: 'Kuruluş', nesneKimligi: id, yeni: { oneri }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
      return { durum: 'Bekliyor' };
    } catch (e) { await c.query('ROLLBACK').catch(() => {}); throw e; } finally { c.release(); }
  });
  s.post('/firma/:id/statu', { preHandler: izinGerekli(b, 'firma.onay') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as StatuGirdisi;
    if (!UUID.test(id)) return yok(y);
    // EKS9-K3 (CEO 21.12.2026), YG-3048: ağa kabul kararı (Onaylı, Koşullu Onaylı, Reddedildi) yalnız Firma Karar Önerisi kartından verilir; başvurudaki firma bu uçtan
    // hiçbir durumda kabul veya ret edilmez (kart onayda olsun olmasın). Kayıtlı firmanın aşama değişikliği statü önerisi yolunda kalır.
    if (['Onaylı', 'Koşullu Onaylı', 'Reddedildi'].includes(g.asama ?? '') && (await b.db.query(`SELECT 1 FROM kurulus WHERE kimlik = $1 AND kayit_asamasi NOT IN ('Onaylı', 'Koşullu Onaylı')`, [id])).rowCount)
      return y.code(409).send({ hata: 'Ağa kabul kararı Bugün sayfanızdaki karar kartından verilir; karar önerisi yoksa Paydaş Yönetimi Uzmanı Karar Önerisi bölümünden onaya gönderir.' });
    const h = await statuKarariUygula(b.db, id, g, { kullanici: o.kullanici, oturum: o.oturum, adres: i.ip, iliski: i.id });
    return h ? y.code(h.kod).send({ hata: h.hata }) : { tamam: true };
  });
  // MTN-4 (CEO 26.11.2026): sicil başvurusunda eksik belgeler firmaya BLD-103 ile bildirilir (portal + e-posta).
  s.post('/firma/:id/eksik-belge', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const l = (((i.body ?? {}) as { belgeler?: string[] }).belgeler ?? []).map((x) => String(x).trim()).filter(Boolean);
    if (!UUID.test(id)) return yok(y);
    if (!l.length) return y.code(400).send({ hata: 'Eksik belgeleri yazınız.' });
    const f = (await b.db.query(`SELECT ticari_unvan FROM kurulus WHERE kimlik = $1`, [id])).rows[0]; if (!f) return yok(y);
    const alicilar = (await b.db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [id])).rows.map((r) => r.kullanici_ref as string);
    if (!alicilar.length) return y.code(409).send({ hata: 'Firmanın portal kullanıcısı bulunmamaktadır; eksik belgeleri telefon veya e-postayla bildiriniz.' });
    await bildir(b.db, { olay: `bld-103:${id}:${new Date().toISOString().slice(0, 16)}`, kullanicilar: alicilar, baslik: `${f.ticari_unvan} · Eksik Belge`, ozet: await metinGetir(b.db, 'BLD-103', 'tr', { liste: l.join(', ') }), eposta: true });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firma Eksik Belge Bildirimi', nesneTuru: 'Kuruluş', nesneKimligi: id, yeni: { belgeler: l }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });
  // YG-360: statü, aşama veya risk derecesi değişikliğini Paydaş Yönetimi Uzmanı gerekçesiyle hazırlar; karar Paydaş Yönetimi Uzmanındadır.
  s.post('/firma/:id/statu-onerisi', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as StatuGirdisi;
    if (!UUID.test(id)) return yok(y);
    const f = (await b.db.query(`SELECT ticari_unvan, kayit_asamasi FROM kurulus WHERE kimlik = $1`, [id])).rows[0]; if (!f) return yok(y);
    // EKS9-K3 (CEO 21.12.2026): başvurunun ağa kabul kararı (Onaylı, Koşullu Onaylı, Reddedildi) yalnız Firma Karar Önerisiyle önerilir.
    if (['Onaylı', 'Koşullu Onaylı', 'Reddedildi'].includes(g.asama ?? '') && !['Onaylı', 'Koşullu Onaylı'].includes(f.kayit_asamasi)) return y.code(409).send({ hata: 'Ağa kabul kararı Firma Karar Önerisiyle önerilir; Karar Önerisi bölümünden onaya gönderiniz.' });
    if (!g.asama && !g.ag && !g.risk) return y.code(400).send({ hata: 'Önerilen aşama, ağ statüsü veya risk derecesini seçiniz.' });
    if (!g.gerekce?.trim()) return y.code(400).send({ hata: 'Öneri gerekçesini yazmanızı rica ederiz.' });
    if ((await b.db.query(`SELECT 1 FROM is_karti WHERE tur = 'Firma Statü Önerisi' AND nesne_kimligi = $1 AND durum = 'Bekliyor'`, [id])).rowCount) return y.code(409).send({ hata: 'Bu firma için karar bekleyen statü önerisi vardır.' });
    const oneri = [g.asama && `Aşama: ${g.asama}`, g.ag && `Ağ statüsü: ${g.ag}`, g.risk && `Risk derecesi: ${g.risk}`].filter(Boolean).join(' · ');
    // ROL-1 (CEO 10.12.2026): öneriyi hazırlayan karar veremez; karar makamının tek sahibi hazırlayansa (ikiz görev) öneri bir üst makama düşer. R01: Paydaş Yönetimi Uzmanı önerir, Strateji ve Paydaş İlişkileri Direktörü onaylar (kalıcı askı ve çıkarma dahil; K-228).
    const [makam] = await zinciriDuzelt(b.db, [await rolId(b.db, 'Strateji ve Paydaş İlişkileri Direktörü')], o.kullanici);
    // EKS9-K1 (CEO 21.12.2026): öneri onay kartıyla gider; kartı taşıyan (Direktör veya ikiz görevde Genel Müdür Yardımcısı) kararı kartta verir (Onayla, Reddet, Gerekçeyle İade Et).
    // Kararın gerektirdiği ek bilgiler (açık dosya planı, koşul son tarihi, pasif nedeni, iyileştirme kanıtı) öneriyle birlikte saklanır.
    const ek = { acikDosyaPlani: g.acikDosyaPlani?.trim() || undefined, kosulSonTarih: g.kosulSonTarih || undefined, pasifNedeni: g.pasifNedeni || undefined, kanit: g.kanit || undefined };
    await islemde(b.db, async (c) => {
      await kartAc(c, { tur: STATU_ONERISI, oncelik: 'Yüksek', baslik: `${f.ticari_unvan} · Statü Önerisi`, ozet: `${oneri} · Gerekçe: ${g.gerekce!.trim()}`.slice(0, 1000), zincir: [makam!], ayrik: [o.kullanici], sahipRol: makam, hazirlayan: o.kullanici, nesneTuru: 'Kuruluş', nesneKimligi: id });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: STATU_ONERISI, nesneTuru: 'Kuruluş', nesneKimligi: id, yeni: { asama: g.asama, ag: g.ag, risk: g.risk, ...ek }, gerekce: g.gerekce!.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    });
    return { tamam: true };
  });
  // EKS-9 (CEO 19.12.2026; YG-1659, K-178): acil güvenlik gerektiren durumda Paydaş Yönetimi Uzmanı geçici askıyı derhâl uygular; karar 1 iş günü içinde
  // Strateji ve Paydaş İlişkileri Direktörünün teyidine gider (Kritik). Görev ayrılığı: uygulayan teyit edemez; Direktör makamı yalnız onda ise Genel Müdür Yardımcısına çıkar.
  s.post('/firma/:id/acil-gecici-aski', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const gerekce = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!UUID.test(id)) return yok(y);
    if (!gerekce) return y.code(400).send({ hata: 'Acil güvenlik gerekçesini yazmanızı rica ederiz.' });
    const f = (await b.db.query(`SELECT ticari_unvan, kayit_asamasi, ag_statusu FROM kurulus WHERE kimlik = $1`, [id])).rows[0] as { ticari_unvan: string; kayit_asamasi: string; ag_statusu: string | null } | undefined;
    if (!f) return yok(y);
    if (!['Onaylı', 'Koşullu Onaylı'].includes(f.kayit_asamasi) || !['Aktif', 'Kısıtlı'].includes(f.ag_statusu ?? '')) return y.code(409).send({ hata: 'Acil geçici askı yalnız ağa kabul edilmiş, Aktif veya Kısıtlı firmaya uygulanır.' });
    const r = await islemde(b.db, async (c) => {
      if (!(await c.query(`UPDATE kurulus SET ag_statusu = 'Geçici Askıda', sonraki_gozden_gecirme_tarihi = NULL, son_statu_karar_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1 AND ag_statusu = $2 RETURNING kimlik`, [id, f.ag_statusu])).rowCount) return null;
      const acikIs = await askiIsKararlariAc(c, id); // YG-1660: her açık iş için ayrı karar
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: ACIL_ASKI_EYLEMI, nesneTuru: 'Kuruluş', nesneKimligi: id, eski: { ag: f.ag_statusu }, yeni: { ag: 'Geçici Askıda' }, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      const kart = await kartAc(c, { tur: ACIL_ASKI_TEYIDI, baslik: `${f.ticari_unvan} · ${ACIL_ASKI_TEYIDI}`, ozet: `Firma geçici askıya alındı (Önceki statü: ${f.ag_statusu}). Gerekçe: ${gerekce}. Onaylarsanız askı sürer; reddederseniz firma önceki statüsüne döner.`.slice(0, 1000),
        oncelik: 'Kritik', hazirlayan: o.kullanici, ayrik: [o.kullanici], zincir: [await rolId(c, 'Strateji ve Paydaş İlişkileri Direktörü')], sonZaman: await isGunuSonu(c, new Date(), 1), nesneTuru: 'Kuruluş', nesneKimligi: id });
      return { kart, acikIs };
    });
    if (!r) return y.code(409).send({ hata: 'Firmanın statüsü bu sırada değişti; sayfayı yenileyip yeniden deneyiniz.' });
    await cozumOrtaginaBildir(b.db, id, 'BLD-106', 'Geçici Askı', { tarih: gunAy(new Date()), gerekçe: gerekce });
    return { durum: 'Geçici Askıda', kart: r.kart, acikIs: r.acikIs };
  });
  s.post('/firma/:id/kullanici', { preHandler: izinGerekli(b, 'firma.onay') }, async (i, y) => {
    const { id } = i.params as { id: string }; const { kullanici } = (i.body ?? {}) as { kullanici?: string };
    if (!UUID.test(id) || !kullanici) return y.code(400).send({ hata: 'Firma ve kullanıcıyı seçiniz.' });
    const h = (await b.db.query(`SELECT kullanici_grubu FROM kullanici_hesabi WHERE kimlik = $1`, [kullanici])).rows[0];
    if (h?.kullanici_grubu !== GRUP && h?.kullanici_grubu !== 'Tedarikçi' && !h?.kullanici_grubu?.startsWith('Tesis Yetkilisi')) return y.code(400).send({ hata: 'Kullanıcı firma hesabı değildir.' });
    await b.db.query(`INSERT INTO kurulus_kullanici VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id, kullanici]);
    return { tamam: true };
  });
  // YG-308: Y seviyesi ölçütlerden önerilir; ölçütün üstünde seviye verilmez. Kısıt ve istisnalar ayrı tutulur.
  s.get('/firma/:id/brans-oneri', { preHandler: izinlerdenBiriGerekli(b, SICIL_OKUMA) }, async (i, y) => {
    const { id } = i.params as { id: string }; const q = i.query as Record<string, string | undefined>;
    if (!UUID.test(id) || !q.brans?.trim()) return y.code(400).send({ hata: 'Branş zorunludur.' });
    return yetkinlikOnerisi(b.db, id, q.brans.trim(), { deneyim: Number(q.deneyim ?? 0), belgeli: q.belgeli === '1', uretici: q.uretici === '1', muhendislik: q.muhendislik === '1' });
  });
  s.post('/firma/:id/brans', { preHandler: izinGerekli(b, 'firma.onay') }, async (i, y) => {
    const { id } = i.params as { id: string }; const g = (i.body ?? {}) as BransGirdisi;
    if (!UUID.test(id)) return y.code(400).send({ hata: 'Branş zorunludur.' });
    // EKS9-K2 (CEO 21.12.2026): Paydaş Yönetimi Uzmanı görevini de taşıyan (ikiz görev) kişi yetkinliği doğrudan kaydetmez; öneri yolu ve başka bir onaylayan gerekir.
    if ((await kullaniciIzinleri(b.db, i.oturum!.kullanici)).includes('firma.kayit')) return y.code(403).send({ hata: 'Görev ayrılığı gereği branş yetkinliğini doğrudan kaydedemezsiniz; "Onaya Gönder" ile öneri olarak gönderiniz, onay başka bir yetkilide olur.' });
    const d = await bransDenetle(b.db, id, g); if ('hata' in d) return y.code(d.kod).send({ hata: d.hata });
    await bransYetkinligiYaz(b.db, id, g, d.seviye, d.on);
    return { tamam: true, seviye: d.seviye, oneri: d.on };
  });
  // EKS9-T6 (CEO 21.12.2026, R01): Paydaş Yönetimi Uzmanı branş yetkinliğini önerir; Strateji ve Paydaş İlişkileri Direktörü onay kartında karara bağlar.
  // Görev ayrılığı: öneren onaylayamaz; Direktör makamı yalnız önerende ise (ikiz görev) onay Genel Müdür Yardımcısına çıkar.
  s.post('/firma/:id/brans-onerisi', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as BransGirdisi;
    if (!UUID.test(id)) return yok(y);
    const f = (await b.db.query(`SELECT ticari_unvan, kayit_asamasi FROM kurulus WHERE kimlik = $1`, [id])).rows[0] as { ticari_unvan: string; kayit_asamasi: string } | undefined; if (!f) return yok(y);
    // SDL-M1 (CEO 31.12.2026): başvurudaki firmanın branşları ayrı kartla değil, Başvuruyu Karara Bağla ekranında işaretlenir ve karar önerisiyle tek onaya gider.
    if (['Başvuru', 'İncelemede'].includes(f.kayit_asamasi)) return y.code(409).send({ hata: 'Başvurudaki firmanın branşları Başvuruyu Karara Bağla bölümünde işaretlenir; karar önerisiyle birlikte tek onaya gider.' });
    const d = await bransDenetle(b.db, id, g); if ('hata' in d) return y.code(d.kod).send({ hata: d.hata });
    const kapsama = g.kapsama ?? 'Bölge'; const bolge = g.bolge?.trim() || null;
    if ((await b.db.query(`SELECT 1 FROM brans_yetkinlik_onerisi WHERE kurulus_ref = $1 AND ana_brans = $2 AND kapsama = $3 AND bolge IS NOT DISTINCT FROM $4 AND durum IN ('Onayda', 'İade Edildi')`, [id, g.brans!.trim(), kapsama, bolge])).rowCount) return y.code(409).send({ hata: 'Bu branş için onay bekleyen öneri vardır.' });
    return islemde(b.db, async (c) => {
      const p = (await c.query(`INSERT INTO brans_yetkinlik_onerisi (kurulus_ref, ana_brans, kapsama, bolge, yetkinlik_seviyesi, deneyim_yili, belgeli_usta, uretici_klas_yetkisi, muhendislik_kapasitesi, kisit_istisna, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING kimlik`,
        [id, g.brans!.trim(), kapsama, bolge, d.seviye, g.deneyim ?? null, Boolean(g.belgeli), Boolean(g.uretici), Boolean(g.muhendislik), g.kisit?.trim() || null, o.kullanici])).rows[0].kimlik as string;
      const kart = await kartAc(c, { tur: BRANS_ONAYI, baslik: `${f.ticari_unvan} · ${g.brans!.trim()} · ${d.seviye} Yetkinlik Önerisi`, ozet: `Branş: ${g.brans!.trim()} · Kapsama: ${kapsama}${bolge ? ` · Bölge: ${bolge}` : ''} · Önerilen seviye: ${d.seviye} (ölçütlere göre en çok ${d.on.seviye})${g.kisit?.trim() ? ` · Kısıt: ${g.kisit.trim()}` : ''}`.slice(0, 1000),
        hazirlayan: o.kullanici, ayrik: [o.kullanici], zincir: [await rolId(c, 'Strateji ve Paydaş İlişkileri Direktörü')], nesneTuru: 'Branş Yetkinliği Önerisi', nesneKimligi: p });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Branş Yetkinliği Önerisi', nesneTuru: 'Kuruluş', nesneKimligi: id, yeni: { brans: g.brans!.trim(), kapsama, bolge, seviye: d.seviye }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { kimlik: p, kart, seviye: d.seviye };
    });
  });
  s.get('/firma/:id/brans-onerileri', { preHandler: izinlerdenBiriGerekli(b, SICIL_OKUMA) }, async (i, y) => {
    const { id } = i.params as { id: string }; if (!UUID.test(id)) return yok(y);
    return (await b.db.query(`SELECT kimlik, ana_brans, kapsama, bolge, yetkinlik_seviyesi, durum, olusturma_zamani FROM brans_yetkinlik_onerisi WHERE kurulus_ref = $1 AND durum IN ('Onayda', 'İade Edildi') ORDER BY olusturma_zamani DESC`, [id])).rows;
  });
  s.post('/firma/:id/belge', { preHandler: izinGerekli(b, 'firma.kayit') }, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { tur?: string; bitis?: string; policeLimit?: number; gozetim?: boolean };
    if (!UUID.test(id) || !g.tur?.trim()) return y.code(400).send({ hata: 'Belge türü zorunludur.' });
    if (g.policeLimit !== undefined && !(Number(g.policeLimit) > 0)) return y.code(400).send({ hata: 'Poliçe limiti geçersizdir.' }); // YG-1471
    // YG-341: SGK ve vergi borcu yoktur yazıları 2 yılda bir yenilenir; bitiş girilmezse alındığı günden 2 yıl sonrası yazılır.
    const ikiYil = /SGK|vergi borcu/i.test(g.tur) && !g.bitis ? new Date(Date.now() + 3 * 3_600_000 + 730 * 86_400_000).toISOString().slice(0, 10) /* İstanbul günü */ : null;
    await b.db.query(`INSERT INTO sicil_belgesi (kurulus_ref, tur, gecerlilik_bitis, kontrol_eden_ref, police_limit_eur, gozetim_muhafaza) VALUES ($1,$2,$3,$4,$5,$6)`, [id, g.tur.trim(), g.bitis ?? ikiYil, o.kullanici, g.policeLimit ?? null, g.gozetim ?? null]);
    return { tamam: true };
  });

  // YG-301, YG-303: Dosya Sorumlusu uygunluk listesinden seçer; uygun olmayan neden yazılı görünür.
  s.get('/firma/uygunluk', oturumlu, async (i, y) => {
    if (i.oturum!.grup !== 'LGM İç Rolü') return y.code(403).send({ hata: 'Bu sayfa LGM personeline açıktır.' });
    const { brans, rol } = i.query as { brans?: string; rol?: string };
    // Tek sorgu: firmaUygunlugu ile aynı kurallar (kayıt aşaması, ağ statüsü, süresi dolan belge, branş yetkisi) toplu hesaplanır.
    const { rows } = await b.db.query(`SELECT k.kimlik, k.sicil_no, k.ticari_unvan, k.ag_statusu, k.risk_derecesi, k.kayit_asamasi,
        (SELECT s.tur FROM sicil_belgesi s WHERE s.kurulus_ref = k.kimlik AND s.gecerlilik_bitis < current_date ORDER BY s.tur LIMIT 1) dolan_belge,
        ($2::text IS NULL OR EXISTS (SELECT 1 FROM brans_yetkinligi x WHERE x.kurulus_ref = k.kimlik AND x.ana_brans = $2 AND x.durum = 'Aktif')) brans_var
      FROM kurulus k WHERE $1 = ANY(k.kayit_rolleri) AND k.kayit_asamasi NOT IN ('Aday', 'Reddedildi') AND k.ag_statusu IS DISTINCT FROM 'Çıkarıldı' ORDER BY k.ticari_unvan`, [rol === 'Tedarikçi' ? rol : 'Çözüm Ortağı', brans || null]);
    return rows.map(({ kayit_asamasi, dolan_belge, brans_var, ...f }) => ({ ...f, engel: uygunlukEngeli({ kayit_asamasi, ag_statusu: f.ag_statusu, dolan_belge, brans_var }) }));
  });

  // YG-253: acil iş emrinde yasak işler (kapsam metninde) ve ortak hata metni.
  const ACIL_YASAK = /onar[ıi]m|değiş(im|tir)|yenile|revizyon|tadilat|montaj|parça/i;
  const ACIL_YASAK_HATA = 'Acil iş emri yalnız ilk tedbiri kapsar; esas onarım, parça değişimi ve kapsam genişletme yapılmaz. Esas onarım için yazılı kapsamla Onarım (ON) iş emri çıkarınız.';
  // İSE-1 (CEO 29.12.2026, YG-435 yerine): bütün iş emri türlerini (KN, ON, EK, PH, GR) dosyanın Teknik Müdürü (atanmış, vekil veya ikiz görevli) çıkarır; acil (AC) değişmedi. YG-322: mali ve kapsam doğrulanmadan yayımlanmaz.
  // YG-322: Dosya Sorumlusu (veya ekipteki Operasyon Müdürü) eşleşmeyen konumda bölgeyi listeden seçer.
  s.get('/dosya/:id/atik-onerisi', oturumlu, async (i, y) => { // YG-330
    const { id } = i.params as { id: string }; const q = i.query as { brans?: string; teklif?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    const metin = await (await import('./yontem_raporu.js')).isEmriBransMetni(b.db, { brans: q.brans?.trim() || null, teklif: q.teklif && UUID.test(q.teklif) ? q.teklif : null });
    return atikOnerisi(b.db, [...new Set(metin.split('; ').filter(Boolean))]);
  });
  // YK-1: bölgeyi dosyanın Dosya Sorumlusu, Operasyon Müdürü veya (İSE-1: iş emrini çıkaran) Teknik Müdürü seçer; seçim alanı da bu denetimle gösterilir.
  const bolgeSecer = async (id: string, k: string) => Boolean((await b.db.query(`SELECT 1 FROM dosya d WHERE d.kimlik = $1 AND (d.dosya_sorumlusu_ref = $2 OR EXISTS (SELECT 1 FROM dosya_ekibi_atamasi a WHERE a.dosya_ref = d.kimlik AND a.kullanici_ref = $2 AND a.rol IN ('Dosya Sorumlusu', 'Operasyon Müdürü', 'Teknik Müdür') AND a.bitis_zamani IS NULL))`, [id, k])).rowCount);
  s.get('/dosya/:id/bolge', oturumlu, async (i, y) => {
    const { id } = i.params as { id: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, i.oturum!.kullanici, id))) return yok(y);
    return { bolge: await dosyaBolgesi(b.db, id), secer: await bolgeSecer(id, i.oturum!.kullanici), secenekler: (await b.db.query(`SELECT deger FROM deger_listesi WHERE liste_kodu = 'LST_BOLGE' ORDER BY sira`)).rows.map((r) => r.deger as string) };
  });
  s.post('/dosya/:id/bolge-sec', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const { bolge } = (i.body ?? {}) as { bolge?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await bolgeSecer(id, o.kullanici))) return y.code(403).send({ hata: 'Bölgeyi Dosya Sorumlusu seçer.' });
    if (!(await b.db.query(`SELECT 1 FROM deger_listesi WHERE liste_kodu = 'LST_BOLGE' AND deger = $1`, [bolge ?? ''])).rowCount) return y.code(400).send({ hata: 'Bölgeyi listeden seçiniz.' });
    await dosyaAlanYaz(b.db, id, { secilen_bolge: bolge });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Dosya Bölgesi Seçildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { bolge }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { bolge };
  });
  // F4 (CEO 26.12.2026): iş emri verme işlevi; uç ve onarım iş emrinin kendiliğinden onaya gönderimi (firma_onarim.ts) aynı denetimleri kullanır. db işlemin istemcisi olabilir.
  const isEmriVer = async (i: { oturum?: { kullanici: string; oturum?: string } | null; params: unknown; body: unknown; ip?: string; id?: string }, y: FastifyReply, db: Pool | PoolClient) => {
    const o = i.oturum!; const { id } = i.params as { id: string };
    const g = (i.body ?? {}) as { sapma?: string; tur?: string; firma?: string; yer?: string; kapsam?: string; bedel?: number; baslangic?: string; bitis?: string; teklif?: string; siralar?: number[]; ana?: string; tehlikeliAtik?: boolean; atikSorumlusu?: string; teknikSonuc?: string; yontem?: string; brans?: string; cokBrans?: boolean; anaSistem?: boolean; kritik?: boolean };
    if (!UUID.test(id) || !(await dosyaErisimi(db, o.kullanici, id))) return yok(y);
    const d = (await db.query(`SELECT * FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (d.statu !== 'Aktif') return y.code(409).send({ hata: 'İş emri yalnız Aktif dosyada verilir.' });
    // F2b (CEO 26.12.2026), İSE-1: onaylı tekliften hazırlanmış onarım iş emri taslağı Teknik Müdürce kontrol edilip bu uçla onaya gönderilir; boş bırakılan alanlar taslaktan gelir.
    const om = await import('./firma_onarim.js');
    const taslakId = (g as { taslak?: string }).taslak;
    const taslak = taslakId ? (UUID.test(taslakId) ? await om.onarimTaslagi(db, id, taslakId) : undefined) : undefined;
    if (taslakId && !taslak) return y.code(409).send({ hata: 'Onarım iş emri taslağı bulunamadı veya gönderilmiştir; sayfayı yenileyiniz.' });
    if (taslak) {
      g.tur = 'ON'; g.teklif = taslak.teklif_ref; g.firma ||= taslak.kurulus_ref;
      g.yer = g.yer?.trim() || taslak.uygulama_yeri; g.kapsam = g.kapsam?.trim() || taslak.kapsam; g.teknikSonuc = g.teknikSonuc?.trim() || taslak.teknik_sonuc || undefined;
      if (g.bedel === undefined || g.bedel === null) g.bedel = taslak.firma_bedeli_eur === null ? undefined : Number(taslak.firma_bedeli_eur);
      (g as { secimGerekcesi?: string }).secimGerekcesi ||= 'Keşif paketini gönderen ve teklifi onaylanan firma';
    } else if (g.tur === 'ON' && g.teklif && UUID.test(g.teklif) && (await db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND teklif_ref = $2 AND is_emri_turu = 'ON' AND statu = 'Taslak' AND yayim_zamani IS NULL AND NOT EXISTS (SELECT 1 FROM is_karti k WHERE k.tur = 'İş Emri' AND k.nesne_kimligi = is_emri.kimlik::text)`, [id, g.teklif])).rowCount)
      return y.code(409).send({ hata: 'Bu teklif için onarım iş emri taslağı hazırlanmıştır; Onarım İş Emri Taslağı bölümünden kontrol edip onaya gönderiniz.' });
    if (g.tur === 'EK') { const kilit = await ekonomikKilitEngeli(db, id); if (kilit) return y.code(409).send({ hata: kilit }); }
    if (d.calisma_durduruldu) return y.code(409).send({ hata: 'Yat sahibi itirazı nedeniyle çalışmalar durdurulmuştur.' });
    if (!['KN', 'AC', 'ON', 'EK', 'GR', 'PH'].includes(g.tur ?? '')) return y.code(400).send({ hata: 'İş emri türünü seçiniz.' });
    // DMO-4 (CEO 28.12.2026, A): onarım, ek iş ve parça hizmeti iş emrinde firma bedeli onaylı tekliften hesaplanır (onaylanan, masraf dışı kalemlerin firma maliyeti
    // toplamı; seçilen paketler verilmişse yalnız onlar). İstemciden gelen bedel kullanılmaz.
    let bedelEngeli: string | null = null;
    if ((g.tur === 'ON' || g.tur === 'EK' || g.tur === 'PH') && g.teklif && UUID.test(g.teklif)) {
      const sr = Array.isArray(g.siralar) && g.siralar.length ? g.siralar : null;
      // T3-112: firma birim maliyeti boş kalem 0 sayılmaz (bedel eksik çıkar); onarım ve ek iş bedeli 0 ise iş emri onay zincirine girmeden yayımlanmaz. Engel teklif denetimlerinden sonra döner.
      const bos = (await om.taslakKalemleri(db, g.teklif)).filter((k) => (!sr || sr.includes(k.sira_no)) && om.firmaBedeliKalemi(k) && (k.birim_maliyet_eur === null || k.birim_maliyet_eur === undefined));
      g.bedel = await om.tekliftenFirmaBedeli(db, g.teklif, sr);
      if (bos.length) bedelEngeli = `Onaylı teklifte firma birim maliyeti boş kalem var: ${bos.map((k) => `${k.sira_no}. ${k.aciklama}`).join(', ')}. Firma bedeli bu maliyetlerden hesaplanır; Ticari Sorumlu teklif kaleminin firma maliyetini girdikten sonra iş emrini onaya gönderiniz.`;
      else if ((g.tur === 'ON' || g.tur === 'EK') && !(Number(g.bedel) > 0)) bedelEngeli = 'Firma bedeli 0,00 EUR çıktı; onarım ve ek iş iş emri bedelsiz yayımlanmaz. Onaylı teklifin firmaya verilecek kalemlerini ve firma maliyetlerini kontrol ediniz.';
    }
    const yde = await yatDegeriEngeli(db, id, g.tur); if (yde) return y.code(409).send({ hata: yde });
    const roller = (await db.query(`SELECT rol FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND bitis_zamani IS NULL`, [id, o.kullanici])).rows.map((r) => r.rol as string);
    const yetkili = g.tur === 'AC' ? 'Operasyon Müdürü' : 'Teknik Müdür'; // İSE-1
    // YG-1596: hasar ilerleyebilir işaretli Yüksek dosyada Teknik Uzman keşfi beklemeden Geçici/Acil Önlem (AC) iş emri açar.
    const geciciOnlem = g.tur === 'AC' && d.hasar_ilerleyebilir && d.oncelik === 'Yüksek' && roller.some((r) => ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)'].includes(r));
    if (!roller.includes(yetkili) && !geciciOnlem && !(yetkili === 'Teknik Müdür' && await (await import('./dosya_rolu.js')).dosyaRolunuTasir(db, id, o.kullanici, yetkili))) return y.code(403).send({ hata: yetkili === 'Teknik Müdür' ? 'İş emrini dosyanın Teknik Müdürü çıkarır.' : `Bu iş emrini ${yetkili} çıkarır.` });
    if (g.tur === 'KN' && g.bedel !== undefined && g.bedel !== null && String(g.bedel).trim() !== '' && Number(g.bedel) < 0) return y.code(400).send({ hata: 'Mali limit sıfır ya da sıfırdan büyük olmalıdır; tutarı kontrol etmenizi rica ederiz.' }); // U1-027 (K33)
    if (g.tur === 'KN' && !(Number(g.bedel) >= 0 && g.bedel !== undefined && g.bedel !== null)) return y.code(400).send({ hata: 'Mali limit boş olan iş emri yayımlanmaz; keşif iş emrinin mali limitini giriniz.' }); // YG-323
    if (!g.yer?.trim() || !g.kapsam?.trim()) return y.code(400).send({ hata: 'Uygulama yeri ve kapsam zorunludur.' });
    // YG-253: acil iş emri yalnız ilk tedbirdir; esas onarım, parça değişimi veya kapsam genişletme içermez.
    if (g.tur === 'AC' && ACIL_YASAK.test(g.kapsam!)) return y.code(400).send({ hata: ACIL_YASAK_HATA });
    if (['ON', 'EK', 'GR'].includes(g.tur!) && !g.teknikSonuc?.trim()) return y.code(400).send({ hata: 'Beklenen teknik sonucu yazınız (işin bitiminde ulaşılacak durum).' }); // YG-320
    if (!g.firma || !UUID.test(g.firma)) return y.code(400).send({ hata: 'Firmayı seçiniz.' });
    if (g.baslangic && g.bitis && new Date(g.bitis).getTime() < new Date(g.baslangic).getTime()) return y.code(400).send({ hata: 'Hedef bitiş tarihini başlangıç tarihinden sonra seçmenizi rica ederiz.' }); // YG-1253
    // YG-311: aynı dosyada aynı türdeki işi reddeden firmaya iş, gerekçesi yazılmadan yeniden atanamaz; yeniden atama denetim izine geçer.
    const red = (await db.query(`SELECT is_emri_no FROM is_emri WHERE dosya_ref = $1 AND kurulus_ref = $2 AND is_emri_turu = $3 AND firma_yaniti = 'Ret' LIMIT 1`, [id, g.firma, g.tur])).rows[0];
    if (red && !(g as { yenidenAtamaGerekcesi?: string }).yenidenAtamaGerekcesi?.trim()) return y.code(409).send({ hata: `Firma ${red.is_emri_no} iş emrini reddetmiştir; aynı firmaya yeniden atama için gerekçe yazınız.`, yenidenAtama: true });
    if (red) await izYaz(db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Reddeden Firmaya Yeniden Atama', nesneTuru: 'Dosya', nesneKimligi: id, gerekce: (g as { yenidenAtamaGerekcesi?: string }).yenidenAtamaGerekcesi!.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    const dBolge = await dosyaBolgesi(db, id);
    // YG-322: bağlama noktası ana verisi varken konumu eşleşmeyen dosyada bölge seçilmeden iş emri yayımlanmaz.
    if (!dBolge && (await db.query(`SELECT 1 FROM baglama_noktasi WHERE bolge IS NOT NULL LIMIT 1`)).rowCount) return y.code(409).send({ hata: `Dosya konumu bir bağlama noktasıyla eşleşmedi; ${await bolgeSecer(id, o.kullanici) ? 'Dosya sayfasındaki Dosya Bölgesi kutusundan bölgeyi seçip kaydedin.' : 'Dosya Sorumlusundan Dosya Bölgesi kutusunda bölgeyi seçmesini isteyin.'}`, islem: 'Dosya Bölgesine Git', hedef: `db-${id}`, yedekHedef: 'bolum-dosya-bölgesi' }); // DMO-2: kim seçecekse ona göre yönlendirme
    { const h = await (await import('./brans.js')).bransHatasi(db, g.brans); if (h) return y.code(400).send({ hata: h }); } // YG-664
    const engel = await firmaUygunlugu(db, g.firma, g.brans ?? null, dBolge);
    if (engel) return y.code(409).send({ hata: engel });
    // YG-326: mesai dışında Kritik iş yalnız acil hizmet veren firmaya verilir.
    if (d.oncelik === 'Kritik' && !(await import('./bildirim.js')).mesaiIcinde(new Date()) && (await db.query(`SELECT 1 FROM kurulus WHERE acil_hizmet_verir LIMIT 1`)).rowCount && !(await db.query(`SELECT 1 FROM kurulus WHERE kimlik = $1 AND acil_hizmet_verir`, [g.firma])).rowCount) return y.code(409).send({ hata: 'Mesai dışında Kritik iş yalnız acil hizmet veren firmaya verilir; acil hizmet listesinden firma seçmenizi rica ederiz.' });
    // YG-1548: dalış ve sıcak işte kanıt yoksa iş emri açılmaz; acil işler beklemez. F5a-K11: denetim, kalemler belirlendikten sonra (aşağıda) yapılır.
    // YG-306: görevlendirme kontrolü; Ret engeller, Koşullu Kabul uyarıyla geçer.
    // YG-1486: yurt dışındaki yatta keşfi LGM Teknik Uzmanı yapar; firmaya keşif iş emri verilmez.
    if (g.tur === 'KN' && (await db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND yurt_disi`, [id])).rowCount) return y.code(409).send({ hata: 'Yurt dışındaki yatta keşif LGM Teknik Uzmanınca yapılmaktadır; keşif iş emri açılmasına gerek yoktur.' });
    // YG-309: işin yürütüleceği tesis firmaya ait olmalıdır.
    const tesis = (g as { tesis?: string }).tesis || null;
    if (tesis && !(UUID.test(tesis) && (await db.query(`SELECT 1 FROM firma_tesisi WHERE kimlik = $1 AND kurulus_ref = $2`, [tesis, g.firma])).rowCount)) return y.code(400).send({ hata: 'Tesis seçilen firmaya ait değildir.' });
    const onceki = (g as { onceki?: string }).onceki || null; // YG-310: önce bitmesi gereken iş emri (aynı dosyada)
    if (onceki && !(UUID.test(onceki) && (await db.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND dosya_ref = $2`, [onceki, id])).rowCount)) return y.code(400).send({ hata: 'Bağımlı olunan iş emri bu dosyada bulunamadı.' });
    if ((g.tur === 'EK' || g.tur === 'GR') && (!g.ana || !UUID.test(g.ana) || !(await db.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND dosya_ref = $2`, [g.ana, id])).rowCount)) return y.code(400).send({ hata: 'Ek İş ve Garanti iş emri bir ana iş emrine bağlanır.' }); // YG-316 // DNT-7: ana iş emri, kontrol kaydından önce doğrulanır
    if (g.tur === 'EK' && (await db.query(`SELECT 1 FROM is_emri WHERE kimlik = $1 AND is_emri_turu = 'AC'`, [g.ana])).rowCount) return y.code(409).send({ hata: ACIL_YASAK_HATA }); // YG-253: acil iş emrinin kapsamı genişletilmez
    const gk = await gorevlendirmeKontrolu(db, { firma: g.firma, dosya: id, brans: g.brans ?? null, tesis, tutar: g.bedel ?? null, cokBrans: g.cokBrans, anaSistem: g.anaSistem, kritik: g.kritik, baslangic: g.baslangic ?? null, bitis: g.bitis ?? null, onceki });
    // YG-305: aynı branşta uygun olmayan diğer aktif firmalar elenme nedeniyle kaydedilir; seçim gerekçesi karar sahibince yazılır.
    const elenen: { firma: string; neden: string }[] = [];
    for (const f of (await db.query(`SELECT kimlik, ticari_unvan FROM kurulus WHERE 'Çözüm Ortağı' = ANY(kayit_rolleri) AND ag_statusu = 'Aktif' AND kimlik <> $1 ORDER BY ticari_unvan LIMIT 25`, [g.firma])).rows) {
      const en = await firmaUygunlugu(db, f.kimlik, g.brans ?? null, dBolge); if (en) elenen.push({ firma: f.ticari_unvan, neden: en });
    }
    await db.query(`INSERT INTO gorevlendirme_kontrolu (dosya_ref, kurulus_ref, gorev_sinifi, sonuc, engeller, uyarilar, yapan_ref, secim_gerekcesi, elenen_adaylar) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, g.firma, gk.sinif, gk.sonuc, gk.engeller, gk.uyarilar, o.kullanici, (g as { secimGerekcesi?: string }).secimGerekcesi?.trim() || null, JSON.stringify(elenen)]);
    if (gk.sonuc === 'Ret') return y.code(409).send({ hata: gk.engeller[0] });
    const karar = (g.tur === 'ON' || g.tur === 'EK' || g.tur === 'PH');
    let kalemler: { kimlik: string; aciklama: string; miktar: string; birim: string; satir_ref: string | null; teknik_pay?: string; olculemez?: boolean; sira_no?: number }[] = [];
    if (karar) {
      if (!g.teklif || !UUID.test(g.teklif)) return y.code(400).send({ hata: 'İş emri onaylı teklife dayanır; teklifi seçiniz.' }); // YG-319
      const t = (await db.query(`SELECT statu, karar, gecerlilik_bitis_tarihi, (karar_zamani AT TIME ZONE 'Europe/Istanbul')::date > gecerlilik_bitis_tarihi gec FROM fiyat_teklifi WHERE kimlik = $1 AND dosya_ref = $2`, [g.teklif, id])).rows[0];
      if (!t || t.statu !== 'Karar' || !['Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü'].includes(t.karar)) return y.code(409).send({ hata: 'İş emri için Onaylanmış teklif bekleniyor.' });
      // YG-324, YG-322: geçerlilik bitişinden sonra verilen onay iş emrine dayanak olmaz; yalnız Süre Dolumu Kabulü ile açılır.
      if (t.gec && t.karar !== 'Süre Dolumu Kabulü') return y.code(409).send({ hata: 'Onay teklifin geçerlilik süresi dolduktan sonra verilmiştir; iş emri için Süre Dolumu Kabulü gerekir.' });
      const cay = await caymaEngeli(db, id);
      if (cay) return y.code(409).send({ hata: cay });
      { const fe = await (await import('./sigorta_fark.js')).odemeFarkiEngeli(db, g.teklif!); if (fe) return y.code(409).send({ hata: fe }); } // YG-891
      // YG-324: yalnız onaylanan paketler seçilir.
      kalemler = (await db.query(`SELECT k.kimlik, k.sira_no, k.aciklama, k.miktar, k.birim, k.satir_ref, coalesce(s.teknik_pay, 0) teknik_pay, k.olculemez FROM fiyat_teklifi_kalemi k LEFT JOIN kapsam_satiri s ON s.kimlik = k.satir_ref WHERE k.teklif_ref = $1 AND k.onay_durumu = 'Onaylandı' AND k.bedel_turu <> 'Masraf' AND ($2::int[] IS NULL OR k.sira_no = ANY($2)) ORDER BY k.sira_no` /* YG-1770: tesis bedeli (Masraf) iş emrine girmez */, [g.teklif, g.siralar ?? null])).rows;
      if (!kalemler.length) return y.code(409).send({ hata: 'Seçilebilecek onaylı kalem yoktur.' });
      // T3-117: iş emri kalemi açıklamasıyla izlenir (ilerleme, doğrulama, bekletme noktası); aynı açıklamalı iki teklif kalemi iş emrinde sıra numarasıyla ayrılır
      // ("Zımpara (Kalem 3)"). Önceden ikinci kalem birincil anahtara takılıp iş emri hiç açılamıyordu.
      { const say = new Map<string, number>(); for (const k of kalemler) say.set(k.aciklama.trim(), (say.get(k.aciklama.trim()) ?? 0) + 1); for (const k of kalemler) if ((say.get(k.aciklama.trim()) ?? 0) > 1) k.aciklama = `${k.aciklama.trim()} (Kalem ${k.sira_no})`; }
      if (bedelEngeli) return y.code(409).send({ hata: bedelEngeli }); // T3-112
      if (g.bedel === undefined) return y.code(400).send({ hata: 'Mali limiti girdikten sonra iş emrini yayımlayabilirsiniz.' }); // YG-323
    }
    // YG-1548, F5a-K11 (CEO 27.12.2026, A): izin engeli iş emri kalemlerinden bulunur; kalem kartela kaleminden geliyorsa kartelanın "İzin Gerektirir" işaretine bakılır,
    // kartela dışı serbest satırda ve kalemsiz iş emrinde (keşif, acil) kapsam metninde kelime kuralı yedektir (uyum.ts satirIzinOlaylari, keşif paketi uyarısıyla aynı kural).
    { const u = await import('./uyum.js'); for (const ol of await u.isEmriIzinOlaylari(db, kalemler, g.kapsam!)) { const ue = await u.uyumEngeli(db, ol, 'Dosya', id, d.oncelik === 'Kritik'); if (ue) return y.code(409).send({ hata: ue }); } }
    // YG-211: sigortasız dosyada keşif, Keşif ve Söküm İzni onaylanmadan KN iş emri açılmaz.
    if (g.tur === 'KN' && d.dosya_niteligi !== 'Sigorta bağlantılı' && !(await db.query(`SELECT 1 FROM onay_talebi WHERE dosya_ref = $1 AND ony_kod IN ('ONY-01', 'ONY-24') AND durum = 'Onaylandı'`, [id])).rowCount) return y.code(409).send({ hata: 'Keşif iş emri için yat sahibinin keşif izni bekleniyor.' });
    { const e1 = await sozlesmeEngeli(db, g.firma!) ?? await blokeSozlesmeDisi(db, id, g.tur!) ?? await kosulEngeli(db, id, g.tur!) ?? await ilaveIsYetkiEngeli(db, id, g.tur!) ?? await yabanciBayrakEngeli(db, id, g.bitis); if (e1) return y.code(409).send({ hata: e1 }); } // YG-923, YG-909, YG-1490, YG-157
    // YG-1487: bireyselde Keşif Ücreti keşiften önce ödenir.
    if (g.tur === 'KN' && d.musteri_turu === 'Bireysel Müşteri' && (await db.query(`SELECT 1 FROM odeme_talebi WHERE dosya_ref = $1 AND tur = 'Keşif Ücreti' AND durum = 'Gönderildi' LIMIT 1`, [id])).rowCount) return y.code(409).send({ hata: 'Keşif iş emri için Keşif Ücreti ödemesi bekleniyor.' });
    // YG-1454: branş ekrandan gelmez; onaylı teklif kalemlerinin kartela branşından türetilir. YNT-3: yöntem raporu yalnız Teknik Müdür istediyse aranır.
    const ym = await import('./yontem_raporu.js'); const bransMetni = ['ON', 'EK'].includes(g.tur!) ? await ym.isEmriBransMetni(db, g) : '';
    if (g.tur === 'ON' && await ym.yontemIstendi(db, id)) { const ye = await ym.yontemEngeli(db, id, Boolean(taslak)); if (ye) { if (!taslak) await ym.yontemHazirlaKartiAc(db, id); return y.code(409).send({ hata: ye }); } } // İZL-5: gereklilik bilinince Teknik Uzmana görev
    return islemDb(db, async (c) => {
      // T3-003: dosyada açık keşif iş emri varken yenisi açılmaz (iki sekme, çift basış, yeniden deneme). Dosya satırı kilitlenir; eşzamanlı istek sırayla denetlenir.
      if (g.tur === 'KN') {
        await c.query(`SELECT 1 FROM dosya WHERE kimlik = $1 FOR UPDATE`, [id]);
        const acik = (await c.query(`SELECT is_emri_no, statu FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND statu NOT IN ('Tamamlandı', 'Kapalı', 'İptal', 'Yerine Geçti') ORDER BY olusturma_zamani LIMIT 1`, [id])).rows[0];
        if (acik) throw Object.assign(new Error(`Dosyada açık keşif iş emri var: ${acik.is_emri_no} (${acik.statu}); yenisini açmak için önce onu iptal ediniz.`), { statusCode: 409 });
      }
      if (/(^|[\s,;])(yapı|gövde|makine|yangın)/i.test(bransMetni)) { // YG-334
        const kl = (await c.query(`SELECT y.klas_durumu, y.tabi_kod FROM yat y WHERE y.kimlik = $1`, [d.yat_ref])).rows[0];
        if (kl?.klas_durumu === 'Evet' || kl?.tabi_kod) await kartAc(c, { tur: 'Klas Kuruluşu Bildirimi', kategori: 'islem', baslik: `${d.dosya_no} · Sörveyör Katılımı Gerekir`, ozet: 'Klas kuruluşuna en az 48 saat önce bildirim yapınız.', oncelik: 'Yüksek', sonZaman: klasBildirimSonu(g.baslangic), sahipKullanici: d.dosya_sorumlusu_ref ?? o.kullanici, nesneTuru: 'Dosya', nesneKimligi: id });
      }
      const no = taslak ? taslak.is_emri_no as string : await altNumara(c, d.dosya_no, g.tur!);
      // F2b: taslak varsa yeni iş emri açılmaz; Teknik Müdürün kontrol ettiği taslak güncellenir ve aynı numarayla onaya gider.
      const e = taslak ? (await c.query(`UPDATE is_emri SET kurulus_ref = $2, uygulama_yeri = $3, kapsam = $4, firma_bedeli_eur = $5, baslangic_tarihi = $6, hedef_bitis_tarihi = $7, tehlikeli_atik = $8, hazirlayan_ref = $9, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Taslak' AND yayim_zamani IS NULL RETURNING *`,
        [taslak.kimlik, g.firma, g.yer!.trim(), g.kapsam!.trim(), g.bedel ?? null, g.baslangic ?? null, g.bitis ?? null, Boolean(g.tehlikeliAtik), o.kullanici])).rows[0]
        : (await c.query(`INSERT INTO is_emri (is_emri_no, is_emri_turu, ana_is_emri_ref, dosya_ref, teklif_ref, kurulus_ref, uygulama_yeri, kapsam, firma_bedeli_eur, baslangic_tarihi, hedef_bitis_tarihi, tehlikeli_atik, hazirlayan_ref) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *`,
        [no, g.tur, g.ana ?? null, id, g.teklif ?? null, g.firma, g.yer!.trim(), g.kapsam!.trim(), g.bedel ?? null, g.baslangic ?? null, g.bitis ?? null, Boolean(g.tehlikeliAtik), o.kullanici])).rows[0];
      if (!e) throw Object.assign(new Error('Onarım iş emri taslağı bu arada gönderildi; sayfayı yenileyiniz.'), { statusCode: 409 });
      if (taslak) await kartKapat(c, om.ONARIM_KONTROL, taslak.kimlik);
      if (g.tur === 'ON') await kartKapat(c, om.ONARIM_ELLE, id); // T3-125
      if (tesis) await c.query(`UPDATE is_emri SET tesis_ref = $2 WHERE kimlik = $1`, [e.kimlik, tesis]); // YG-309
      if (onceki) await c.query(`UPDATE is_emri SET onceki_is_emri_ref = $2 WHERE kimlik = $1`, [e.kimlik, onceki]); // YG-310
      if (g.atikSorumlusu?.trim()) await c.query(`UPDATE is_emri SET atik_sorumlusu = $2 WHERE kimlik = $1`, [e.kimlik, g.atikSorumlusu.trim()]); // YG-330
      // YG-320: beklenen teknik sonuç ve yöntem kayda geçer; LGM sorumlu rolü sahada Saha Koordinatörü, yoksa Teknik Uzmandır.
      { const ss = (await c.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Saha Koordinatörü' AND bitis_zamani IS NULL`, [id])).rowCount;
        await c.query(`UPDATE is_emri SET teknik_sonuc = $2, yontem = $3, sorumlu_rol = $4, ana_brans = $5, gorev_sinifi = $6 WHERE kimlik = $1`, [e.kimlik, g.teknikSonuc?.trim() || null, g.yontem?.trim() || null, ss ? 'Saha Koordinatörü' : 'Teknik Uzman', g.brans ?? null, gk.sinif]); } // YG-309
      // YG-321: onaylı teklifin kapsam cetvelindeki hariç ve varsayımlar iş emrine kopyalanır; bağımlılıklar ekrandan yazılır.
      { const cv = g.teklif && UUID.test(g.teklif) ? (await c.query(`SELECT k.dahil_haric, k.varsayimlar FROM fiyat_teklifi f JOIN kapsam_cetveli k ON k.kimlik = f.cetvel_ref WHERE f.kimlik = $1`, [g.teklif])).rows[0] : null;
        // YG-139: keşif iş emrinde onaylı İlk Kapsamın varlık/sistem, faaliyet, kabul ölçütü, hariçleri ve varsayımları firma portalına iş emriyle gider.
        const ik = g.tur === 'KN' ? (await c.query(`SELECT varlik_sistem, faaliyet, beklenen_cikti, kabul_olcutu, hariclar, varsayimlar FROM ilk_kapsam WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY surum DESC LIMIT 1`, [id])).rows[0] : null;
        await c.query(`UPDATE is_emri SET haricler = $2, varsayimlar = $3, bagimliliklar = $4${ik ? `, kapsam = kapsam || $5` : ''} WHERE kimlik = $1`, [e.kimlik, cv?.dahil_haric ?? ik?.hariclar ?? null, cv?.varsayimlar ?? ik?.varsayimlar ?? null, (g as { bagimliliklar?: string }).bagimliliklar?.trim() || null, ...(ik ? [`\n\nİlk Kapsam: ${ik.varlik_sistem} · ${ik.faaliyet} · Beklenen çıktı: ${ik.beklenen_cikti} · Kabul ölçütü: ${ik.kabul_olcutu}`] : [])]); }
      if (g.tur === 'KN') await (await import('./ticari_atama.js')).ticariAtamaAc(c, id); // YG-1600
      if (g.tur === 'KN') await kartlariKapat(c, { tur: 'Firma Ek İş Bildirdi', nesne: id, durum: ['Bekliyor', 'İade Edildi'] }); // DMO-8: ek keşif iş emri verilince firmanın ek iş bildirimi kartı kapanır
      if (g.tur === 'ON') await ym.yontemSinirAktar(c, e.kimlik, id); // PRS-1
      if (g.tur === 'EK') await kartlariKapat(c, { tur: 'Ek İş İş Emri Gerekli', nesne: (await c.query(`SELECT kimlik::text k FROM sapma_kaydi WHERE dosya_ref = $1 AND zarf_genisledi`, [id])).rows.map((x) => x.k as string), durum: ['Bekliyor', 'İade Edildi'] }, 'Tamamlandı'); // TST2-05: ek iş emri verilince zarf kartı kapanır
      if (g.tur === 'EK' && g.sapma && UUID.test(g.sapma)) { const zs = await sapmaKaydiGuncelleEkIsEmriRef(c, [g.sapma, id, e.kimlik]); if (zs.rowCount) await kartKapat(c, 'Ek İş İş Emri Gerekli', g.sapma); } // YG-407
      for (const k of kalemler) await c.query(`INSERT INTO is_emri_kalemi (is_emri_ref, teklif_kalem_ref, satir_ref, aciklama, miktar, birim, teknik_pay, olculemez) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`, [e.kimlik, k.kimlik, k.satir_ref, k.aciklama, k.miktar, k.birim, k.teknik_pay ?? 0, k.olculemez === true]);
      // YG-196: onaylanmayan opsiyon, koşullu ve alternatif kalemler uygulanmaz; iş emrinde ayrı ve görünür listelenir.
      if (g.teklif && UUID.test(g.teklif)) { const sm = (await c.query(`SELECT string_agg(k.sira_no || '. ' || k.aciklama || coalesce(' (' || s.satir_turu || ')', ''), '; ' ORDER BY k.sira_no) l FROM fiyat_teklifi_kalemi k LEFT JOIN kapsam_satiri s ON s.kimlik = k.satir_ref WHERE k.teklif_ref = $1 AND k.opsiyon AND k.onay_durumu IS DISTINCT FROM 'Onaylandı'`, [g.teklif])).rows[0].l; if (sm) await c.query(`UPDATE is_emri SET secilmeyen_kalemler = $2 WHERE kimlik = $1`, [e.kimlik, sm]); }
      // SDL-K4 (CEO 31.12.2026): onarım iş emrinin firma bedeli (aynı teklife dayanan geçerli onarım iş emirleriyle birlikte) sigortaca onaylanan kalemlerin firma
      // maliyetini aşmıyorsa yeniden parasal onay istenmez; TİD'in parasal onayı teklifte verilmiştir, iş emri onaysız yayımlanır. Aşarsa ya da ek iş emriyse ONZ-1 zinciri işler.
      const teklifIcinde = g.tur === 'ON' && g.bedel !== undefined && g.bedel > 0 && g.teklif && UUID.test(g.teklif) ? await (async () => {
        const mal = Number((await c.query(`SELECT coalesce(sum(k.birim_maliyet_eur * k.miktar), 0) t FROM fiyat_teklifi_kalemi k JOIN fiyat_teklifi f ON f.kimlik = k.teklif_ref WHERE k.teklif_ref = $1 AND k.onay_durumu = 'Onaylandı' AND f.statu = 'Karar' AND f.karar IN ('Tam Onay', 'Kısmi Onay', 'Koşullu Onay', 'Süre Dolumu Kabulü')`, [g.teklif])).rows[0].t);
        const diger = Number((await c.query(`SELECT coalesce(sum(firma_bedeli_eur), 0) t FROM is_emri WHERE teklif_ref = $1 AND kimlik <> $2 AND is_emri_turu = 'ON' AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti')`, [g.teklif, e.kimlik])).rows[0].t);
        return mal > 0 && R2(diger + Number(g.bedel)) <= R2(mal);
      })() : false;
      if (teklifIcinde) {
        await izYaz(c, { aktor: o.kullanici, eylem: 'İş Emri Onaysız (Teklif İçinde)', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { bedel: Number(g.bedel), teklif: g.teklif }, gerekce: 'SDL-K4: firma bedeli onaylı teklifteki firma maliyetinin içinde; parasal onay teklifte verildi.', sonuc: 'Başarılı' });
        await yayimla(c, e);
      } else if (g.bedel !== undefined && g.bedel > 0) {
        // YG-302: son onay limite göre; kümülatif izlenir. ONE-1 A (CEO 31.12.2026): kümülatife yalnız gönderilmiş ve geçerli iş emirleri katılır (Taslak, gönderilmemiş,
        // İptal ve Yerine Geçti katılmaz); yeni iş emrinin bedeli bunlara eklenerek son makam seçilir. Kartta iş emrinin bedeli ve dosya toplamı ayrı yazar.
        const onceki = Number((await c.query(`SELECT coalesce(sum(firma_bedeli_eur), 0) t FROM is_emri WHERE dosya_ref = $1 AND kimlik <> $2 AND statu NOT IN ('Taslak', 'İptal', 'Yerine Geçti')`, [id, e.kimlik])).rows[0].t);
        const kum = R2(onceki + Number(g.bedel));
        const zincir = await parasalZincir(c, g.tur === 'AC' ? ARA_ACIL : ARA_ISLEM, await sonMakam(c, kum));
        await c.query(`UPDATE is_emri SET statu = 'İç Onayda' WHERE kimlik = $1`, [e.kimlik]);
        // F4 (RK2-A): ruhsat veya kimlik belgesi eksikse onarım iş emri onay kartında uyarı olarak yazar (engel değildir).
        const rk = g.tur === 'ON' ? await (await import('./portal.js')).ruhsatKimlikEksikleri(c, id) : [];
        await kartAc(c, { tur: 'İş Emri', baslik: `${no} · İş Emri Onayı`, ozet: `Bu iş emri ${Number(g.bedel).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR · Dosya toplamı ${kum.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} EUR${rk.length ? ` · Uyarı: ruhsat ve kimlik belgesi eksik (${rk.join(', ')}); belgeler Dosya sayfasındaki Belgeler bölümünden yüklenir, onayı engellemez.` : ''}`, oncelik: d.oncelik === 'Kritik' ? 'Kritik' : 'Normal', hazirlayan: o.kullanici, zincir, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
      } else if (g.tur === 'KN') await kesifIsEmriniGonder(c, e); // YG-1597, F2b: mali limit 0 olan keşif iş emri onaysız oluşur ve firmaya kendiliğinden gider
      else await yayimla(c, e);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İş Emri Oluşturuldu', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { no, tur: g.tur }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      // YG-331: yatın bulunduğu tesiste dış firma kuralı ve işletme izni uyarıları (engel değil).
      const bt = (await c.query(`SELECT t.ad, t.dis_firma_kurali, t.izin_turu, t.izin_gecerlilik FROM dosya d JOIN firma_tesisi t ON t.kimlik = d.bulundugu_tesis_ref WHERE d.kimlik = $1`, [id])).rows[0];
      const uyarilar: string[] = [];
      if (bt && ['Yasak', 'Kısıtlı'].includes(bt.dis_firma_kurali)) uyarilar.push(`Yatın bulunduğu ${bt.ad} tesisinde dış firma kuralı: ${bt.dis_firma_kurali}. Firmanın tesise girişini tesisle teyit ediniz.`);
      if (bt && (!bt.izin_turu || (bt.izin_gecerlilik && new Date(bt.izin_gecerlilik) < new Date())) && /sıcak|kaynak|boya|zımpara|gövde|antifouling|zehirli boya/i.test(`${g.brans ?? ''} ${g.kapsam ?? ''}`)) uyarilar.push(`${bt.ad} tesisinin işletme izni kayıtlı değil veya süresi geçmiş; sıcak iş, boya, zımpara, gövde ve antifouling işleri için tesisin iznini teyit ediniz.`);
      return { kimlik: e.kimlik, isEmriNo: no, uyarilar };
    });
  };
  s.post('/dosya/:id/is-emri', oturumlu, async (i, y) => isEmriVer(i, y, b.db));
  icCagriKaydet('isEmri', b.db, (async (c: PoolClient, kullanici: string, dosya: string, govde: Record<string, unknown>) => {
    let kod = 200; const sahte = { code(n: number) { kod = n; return { send: (x: unknown) => ({ __sahte: true, x }) }; } } as unknown as FastifyReply;
    try { const r = await isEmriVer({ oturum: { kullanici }, params: { id: dosya }, body: govde }, sahte, c) as { __sahte?: boolean; x?: unknown }; return r && r.__sahte ? { kod, govde: r.x as Record<string, unknown> } : { kod: 200, govde: r as Record<string, unknown> }; }
    catch (x) { return { kod: (x as { statusCode?: number }).statusCode ?? 500, govde: { hata: (x as Error).message } }; }
  }) as IsEmriIcCagri);

  // YG-291, YG-294, YG-295, YG-436: firma yalnız kendi iş emrini görür; müşteri fiyatı, yat sahibi ve sigorta bilgisi yoktur.
  const firmaIsEmri = async (id: string, k: string) => {
    const f = await firmam(k);
    if (!f || !UUID.test(id)) return undefined;
    return (await b.db.query(`SELECT e.*, (SELECT a.is_emri_no FROM is_emri a WHERE a.kimlik = e.ana_is_emri_ref) AS ana_is_emri_no, d.dosya_no, d.oncelik, y.yat_adi, y.tur AS yat_turu, y.tam_boy_m, y.govde_malzemesi FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE e.kimlik = $1 AND e.kurulus_ref = $2`, [id, f])).rows[0];
  };
  const firmaGorunum = (e: Record<string, any>) => ({ hakedisBekliyor: e.hakedis_bekliyor === true /* T3-130 */, /** Y-05 (K38): keşifsiz teklif izinli keşif iş emri (kabul adımı yok) */ kesifsizIzin: e.is_emri_turu === 'KN' && e.statu === 'Kabul Bekliyor' && e.kesifsiz_izin === true, kimlik: e.kimlik, dosya: e.dosya_ref, isEmriNo: e.is_emri_no, tur: e.is_emri_turu, statu: e.statu, anaIsEmri: e.ana_is_emri_ref, anaIsEmriNo: e.ana_is_emri_no ?? null, dosyaNo: e.dosya_no, oncelik: e.oncelik, yat: e.yat_adi, yatTuru: e.yat_turu, boy: e.tam_boy_m, govde: e.govde_malzemesi, yer: e.uygulama_yeri, kapsam: e.kapsam, teknikSonuc: e.teknik_sonuc ?? null, yontem: e.yontem ?? null, sorumluRol: e.sorumlu_rol ?? null, bedel: e.firma_bedeli_eur, baslangic: e.baslangic_tarihi, bitis: e.hedef_bitis_tarihi, yanitSon: e.yanit_son, yanit: e.firma_yaniti, tehlikeliAtik: e.tehlikeli_atik, secilmeyenKalemler: e.secilmeyen_kalemler ?? null });

  s.get('/firma-portal/ana', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await firmam(o.kullanici);
    if (!f) return y.code(403).send({ hata: 'Bu sayfa Çözüm Ortağı kullanıcılarına açıktır.' });
    const { rows } = await b.db.query(`SELECT e.*, (SELECT a.is_emri_no FROM is_emri a WHERE a.kimlik = e.ana_is_emri_ref) AS ana_is_emri_no, d.dosya_no, d.oncelik, (d.kesifsiz_teklif_izni IS NOT NULL) AS kesifsiz_izin /* Y-05 (K38) */, y.yat_adi, y.tur AS yat_turu, y.tam_boy_m, y.govde_malzemesi, (e.statu = 'Tamamlandı' AND e.is_emri_turu <> 'KN' AND e.firma_bedeli_eur > 0 AND coalesce((SELECT sum(h.bu_donem_brut) FROM hakedis h WHERE h.is_emri_ref = e.kimlik AND h.statu <> 'Reddedildi'), 0) < e.firma_bedeli_eur) AS hakedis_bekliyor FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE e.kurulus_ref = $1 AND e.statu NOT IN ('Taslak', 'İç Onayda', 'İptal', 'Yerine Geçti') ORDER BY e.statu = 'Kabul Bekliyor' DESC, e.yanit_son, e.olusturma_zamani DESC`, [f]);
    // ONY-22 (D-067): ilk girişte onaylı portal rehberi; okununca bir daha gösterilmez.
    let rehber: { baslik: string; metin: string; dugme: string } | null = null;
    if (!(await b.db.query(`SELECT 1 FROM kurulus_kullanici WHERE kullanici_ref = $1 AND rehber_okuma_zamani IS NOT NULL LIMIT 1`, [o.kullanici])).rowCount) {
      const dil = (await b.db.query(`SELECT tercih_dili FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0]?.tercih_dili === 'İngilizce' ? 'en' : 'tr';
      rehber = (await b.db.query(`SELECT baslik, metin, dugme FROM sablon_metni WHERE kod = 'ONY-22' AND dil = $1 AND durum = 'Yürürlükte' ORDER BY surum DESC LIMIT 1`, [dil])).rows[0] ?? null;
    }
    return { isEmirleri: rows.map(firmaGorunum), rehber };
  });
  s.post('/firma-portal/rehber-okundu', oturumlu, async (i, y) => {
    const o = i.oturum!; if (!(await firmam(o.kullanici))) return y.code(403).send({ hata: 'Bu sayfa Çözüm Ortağı kullanıcılarına açıktır.' });
    await b.db.query(`UPDATE kurulus_kullanici SET rehber_okuma_zamani = coalesce(rehber_okuma_zamani, now()) WHERE kullanici_ref = $1`, [o.kullanici]);
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Portal Rehberi Okundu', nesneTuru: 'Kullanıcı', nesneKimligi: o.kullanici, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { tamam: true };
  });

  // YG-1574: İşleminizi Bekleyenler; acil iş emri, rapor/fiyat son zamanı, uygunsuzluk yanıtı ve kapatılmamış günlük kayıt; en yakın son zaman önce.
  s.get('/firma-portal/bekleyenler', oturumlu, async (i, y) => {
    const o = i.oturum!; const f = await firmam(o.kullanici);
    if (!f) return y.code(403).send({ hata: 'Bu sayfa Çözüm Ortağı kullanıcılarına açıktır.' });
    // K28: her satır dosya no ve yat adını da taşır; ekran iş ortağı cümlesini dosya no (yat adı) ile kurar. baslik eski istemciler için korunur.
    const l: { tur: string; baslik: string; isEmri: string | null; son: string | null; acil: boolean; dosyaNo?: string | null; yat?: string | null; isEmriNo?: string | null; tarih?: string | null; ek?: string | null }[] = [];
    for (const e of (await b.db.query(`SELECT e.kimlik, e.is_emri_no, e.statu, e.yanit_son, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kurulus_ref = $1 AND d.oncelik = 'Kritik' AND e.statu IN ('Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli')`, [f])).rows)
      l.push({ tur: 'Acil İş Emri', baslik: `${e.is_emri_no} · ${e.statu}`, isEmri: e.kimlik, son: e.statu === 'Kabul Bekliyor' ? e.yanit_son : null, acil: true, dosyaNo: e.dosya_no, yat: e.yat_adi, isEmriNo: e.is_emri_no, ek: e.statu });
    for (const e of (await b.db.query(`SELECT e.kimlik, e.dosya_ref, e.is_emri_no, e.firma_kabul_zamani, d.oncelik, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, EXISTS (SELECT 1 FROM firma_teknik_raporu r WHERE r.is_emri_ref = e.kimlik) rapor, EXISTS (SELECT 1 FROM firma_fiyat_teklifi x WHERE x.dosya_ref = e.dosya_ref AND x.kurulus_ref = e.kurulus_ref) fiyat
      FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kurulus_ref = $1 AND e.is_emri_turu = 'KN' AND e.firma_kabul_zamani IS NOT NULL AND e.statu NOT IN ('İptal', 'Kapalı', 'Yerine Geçti') AND d.statu <> 'Kapalı'`, [f])).rows) {
      // F2a (CEO 25.12.2026): rapor ve teklif tek pakettir; iade edilen paket düzeltme bekler. Paketsiz eski kayıtlarda önceki iki satır sürer.
      const paket = (await b.db.query(`SELECT durum FROM kesif_paketi WHERE is_emri_ref = $1 ORDER BY surum DESC LIMIT 1`, [e.kimlik])).rows[0]?.durum as string | undefined;
      const son = (await raporSonZamani(b.db, e.oncelik, new Date(e.firma_kabul_zamani))).toISOString(); const yer = { dosyaNo: e.dosya_no as string, yat: e.yat_adi as string | null, isEmriNo: e.is_emri_no as string };
      if (paket === 'İade Edildi') { l.push({ tur: 'Teknik Rapor ve Fiyat Teklifi (Düzeltme)', baslik: e.is_emri_no, isEmri: e.kimlik, son: null, acil: e.oncelik === 'Kritik', ...yer }); continue; }
      if (paket || (e.rapor && e.fiyat)) continue;
      if (!e.rapor) { l.push({ tur: 'Teknik Rapor ve Fiyat Teklifi', baslik: e.is_emri_no, isEmri: e.kimlik, son, acil: e.oncelik === 'Kritik', ...yer }); continue; }
      if (!e.fiyat && !(await baskaTeklifIletildi(e.dosya_ref, f))) l.push({ tur: 'Firma Fiyat Teklifi', baslik: e.is_emri_no, isEmri: e.kimlik, son, acil: e.oncelik === 'Kritik', ...yer });
    }
    for (const u of (await b.db.query(`SELECT u.uygunsuzluk_no, u.sinif, u.hedef_zamani, u.is_emri_ref, d.dosya_no, y.yat_adi FROM uygunsuzluk u LEFT JOIN is_emri e ON e.kimlik = u.is_emri_ref LEFT JOIN dosya d ON d.kimlik = e.dosya_ref LEFT JOIN yat y ON y.kimlik = d.yat_ref WHERE u.sorumlu_firma_ref = $1 AND u.firma_yaniti IS NULL AND u.statu NOT IN ('Kapalı', 'Geçersiz')`, [f])).rows)
      l.push({ tur: 'Uygunsuzluk Yanıtı', baslik: `${u.uygunsuzluk_no} · ${u.sinif}`, isEmri: u.is_emri_ref, son: u.hedef_zamani, acil: u.sinif === 'Kritik', dosyaNo: u.dosya_no, yat: u.yat_adi, ek: u.uygunsuzluk_no });
    for (const g of (await b.db.query(`SELECT k.tarih::text tarih, e.kimlik, e.is_emri_no, d.dosya_no, y.yat_adi FROM firma_gunluk_kaydi k JOIN is_emri e ON e.kimlik = k.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE k.kurulus_ref = $1 AND k.durum = 'Açık' AND k.tarih < (now() AT TIME ZONE 'Europe/Istanbul')::date ORDER BY k.tarih`, [f])).rows)
      l.push({ tur: 'Kapatılmamış Günlük Kayıt', baslik: `${g.is_emri_no} · ${g.tarih.split('-').reverse().join('.')}`, isEmri: g.kimlik, son: null, acil: false, dosyaNo: g.dosya_no, yat: g.yat_adi, isEmriNo: g.is_emri_no, tarih: g.tarih.split('-').reverse().join('.') });
    // DNT-23 (EKSD-10, DNT-22b): Fatura Düzenleme Bildirimi gelmiş, fatura bilgisi girilmemiş hakediş; bildirim yoksa firmadan beklenen bir şey yoktur.
    const { faturaBildirimiEsaslari } = await import('./ticari.js');
    for (const h of (await b.db.query(`SELECT h.hakedis_no, e.kimlik, e.is_emri_no, e.dosya_ref, d.dosya_no, y.yat_adi FROM hakedis h JOIN is_emri e ON e.kimlik = h.is_emri_ref JOIN dosya d ON d.kimlik = e.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE e.kurulus_ref = $1 AND (h.firma_fatura_no IS NULL OR h.firma_fatura_tarihi IS NULL) AND h.statu = ANY($2) ORDER BY h.olusturma_zamani`, [f, FATURA_GIRILIR])).rows)
      if ((await faturaBildirimiEsaslari(b.db, h.kimlik, h.dosya_ref)).length) l.push({ tur: 'Fatura Bilgisi', baslik: `${h.is_emri_no} · ${h.hakedis_no}`, isEmri: h.kimlik, son: null, acil: false, dosyaNo: h.dosya_no, yat: h.yat_adi, isEmriNo: h.is_emri_no, ek: h.hakedis_no });
    return l.sort((a, c) => Number(c.acil) - Number(a.acil) || (a.son ? new Date(a.son).getTime() : Infinity) - (c.son ? new Date(c.son).getTime() : Infinity));
  });

  s.get('/firma-portal/is-emri/:id', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsEmri((i.params as { id: string }).id, o.kullanici);
    if (!e) return yok(y);
    // YG-311: kabul öncesi kapsam, hedef süre, kalem bazında teslim (kabul) ölçütü ve güvenlik gereği birlikte gösterilir.
    // AÇ-2 (CEO 26.12.2026): firma kalem bazında kendi verdiği birim fiyatı (keşif paketindeki firma fiyat teklifi kalemi) ve tutarı (birim fiyat × miktar) görür. Fiyat yalnız
    // bu firmanın kendi teklif kaleminden okunur (teklif kalemindeki bağ, yoksa aynı kapsam satırı); LGM satış fiyatı, katsayı ve pay sorguya hiç girmez. İş emri PDF'i fiyatsız kalır.
    // FKL-K5 (CEO 28.12.2026): LGM iş emrinde yapılacak işleri Ana / Alt / Tali Branş ve İşlem Kalemi olarak iletir; kartela kodu firma yanıtına girmez.
    const kalemler0 = (await b.db.query(`SELECT k.aciklama, k.miktar, k.birim, k.gerceklesen_miktar, (k.gerceklesen_miktar + coalesce((SELECT sum(i.miktar) FROM is_emri_ilerleme i WHERE i.is_emri_ref = k.is_emri_ref AND i.aciklama = k.aciklama AND NOT i.dogrulandi AND i.iade_zamani IS NULL), 0))::float beyan_miktar /* SDL-K13 */, s.kabul_olcutu, k.teknik_pay, k.olculemez, coalesce(s.kartela_kodu, (SELECT t.kartela_kodu FROM fiyat_teklifi_kalemi t WHERE t.kimlik = k.teklif_kalem_ref)) kartela_kodu, fk.birim_fiyat_eur::float birim_fiyat, CASE WHEN fk.birim_fiyat_eur IS NULL THEN NULL ELSE round(fk.birim_fiyat_eur * k.miktar, 2)::float END tutar
        FROM is_emri_kalemi k LEFT JOIN kapsam_satiri s ON s.kimlik = k.satir_ref
        LEFT JOIN LATERAL (SELECT x.birim_fiyat_eur FROM firma_fiyat_kalemi x JOIN firma_fiyat_teklifi f ON f.kimlik = x.teklif_ref
          WHERE f.kurulus_ref = $2 AND (x.kimlik = (SELECT t.firma_kalem_ref FROM fiyat_teklifi_kalemi t WHERE t.kimlik = k.teklif_kalem_ref) OR (k.satir_ref IS NOT NULL AND x.satir_ref = k.satir_ref))
          ORDER BY (x.kimlik = (SELECT t.firma_kalem_ref FROM fiyat_teklifi_kalemi t WHERE t.kimlik = k.teklif_kalem_ref)) DESC NULLS LAST, f.olusturma_zamani DESC LIMIT 1) fk ON true
        WHERE k.is_emri_ref = $1 ORDER BY k.aciklama`, [e.kimlik, e.kurulus_ref])).rows;
    const kalemler = (await (await import('./kalem_brans.js')).bransEkle(b.db, kalemler0)).map(({ kartela_kodu: _k, ...x }) => x);
    const kesif = e.is_emri_turu === 'KN' ? (await b.db.query(`SELECT guvenlik_hazirligi, erisim_kisitlari FROM kesif WHERE dosya_ref = $1 ORDER BY planlanan_baslangic DESC LIMIT 1`, [e.dosya_ref])).rows[0] : undefined;
    const guvenlik = [e.calisma_izni_gerekli ? 'Tesis çalışma izni gereklidir (belge YATONET 360\'a yüklenir; en fazla 12 saat geçerli).' : null, e.tehlikeli_atik ? `Tehlikeli atık çıkar; atık kayıtla bertaraf edilir.${e.atik_sorumlusu ? ` Atık Sorumlusu: ${e.atik_sorumlusu}.` : ''}` : null, kesif?.guvenlik_hazirligi ? `Güvenlik hazırlığı: ${kesif.guvenlik_hazirligi}` : null, kesif?.erisim_kisitlari ? `Erişim kısıtı: ${kesif.erisim_kisitlari}` : null].filter(Boolean);
    // YG-132: firma işaretlemesi kendiliğinden gelir: iş emri kalemlerindeki bölge kodlarının hasar haritası çizimi (son sürüm) salt okunur verilir.
    const bolgeler = (await b.db.query(`SELECT DISTINCT ON (h.bolge_kodu) h.bolge_kodu, h.gorunus, h.referans_hat, h.boyuna_konum_m, h.enine_konum_cm, h.cizim_isaret FROM hasar_bolgesi h
        WHERE h.dosya_ref = $1 AND upper(h.bolge_kodu) IN (SELECT upper(s.bolge_kodu) FROM is_emri_kalemi k JOIN kapsam_satiri s ON s.kimlik = k.satir_ref WHERE k.is_emri_ref = $2 AND s.bolge_kodu IS NOT NULL)
        ORDER BY h.bolge_kodu, h.surum DESC`, [e.dosya_ref, e.kimlik])).rows;
    // EKSD-10, DNT-22b: Hakediş formunda fatura kuru girilmez; firmaya gönderilen Fatura Düzenleme Bildirimindeki tarih ve kur salt okunur gösterilir (bildirim yoksa boş).
    const fb = (await (await import('./ticari.js')).faturaBildirimiEsaslari(b.db, e.kimlik, e.dosya_ref))[0];
    // DNT-23: gönderilen hakedişler; fatura bilgisi (no ve bildirimdeki tarih) tamamlanmamış (doğrulama bekleyen veya doğrulanmış) hakedişte bildirim gelince portalde Fatura Bilgisi alanı açılır.
    const faturaBildirimi = fb ? { tarih: fb.tarih, kur: fb.kur } : null;
    // OND-08: gerekçeyle iade edilen hakedişin gerekçesi (denetim izinden) firmaya gösterilir.
    const hakedisler = (await b.db.query(`SELECT h.kimlik, h.hakedis_no, h.statu, h.bu_donem_brut, h.net, h.firma_fatura_no, h.firma_fatura_tarihi::text AS firma_fatura_tarihi, h.fatura_iade_gerekcesi,
        CASE WHEN h.statu = 'Reddedildi' THEN (SELECT z.gerekce FROM denetim_izi z WHERE z.eylem = 'Hakediş Gerekçeyle İade Edildi' AND z.nesne_kimligi = h.kimlik::text ORDER BY z.kimlik DESC LIMIT 1) END red_gerekcesi FROM hakedis h WHERE h.is_emri_ref = $1 ORDER BY h.sira_no`, [e.kimlik])).rows
      .map((h) => { const bekliyor = (!h.firma_fatura_no || !h.firma_fatura_tarihi) && FATURA_GIRILIR.includes(h.statu); return { kimlik: h.kimlik, hakedisNo: h.hakedis_no, statu: h.statu, brut: h.bu_donem_brut, net: h.net, faturaNo: h.firma_fatura_no, faturaTarihi: h.firma_fatura_tarihi, faturaBekleniyor: bekliyor, iadeGerekcesi: bekliyor ? h.fatura_iade_gerekcesi : null, faturaBildirimi: bekliyor ? faturaBildirimi : null, redGerekcesi: h.red_gerekcesi ?? null }; });
    // F2b: keşif iş emrinin kabulünde keşif tarihi istenir mi; kurulmuş planın tarihi firmaya gösterilir.
    const kesifTarihiGerekir = e.is_emri_turu === 'KN' && e.statu === 'Kabul Bekliyor' && await (await import('./saha.js')).firmaKesifTarihiGerekir(b.db, e.dosya_ref);
    const kesifZamani = e.is_emri_turu === 'KN' ? (await b.db.query(`SELECT planlanan_baslangic FROM kesif WHERE dosya_ref = $1 AND durum IN ('Planlandı', 'Tamamlandı') ORDER BY olusturma_zamani DESC LIMIT 1`, [e.dosya_ref])).rows[0]?.planlanan_baslangic ?? null : null;
    // F4: onarım ve ek iş emrinin kabulünde işaretlenecek işe başlama ön koşulları.
    const onKosullar = ['ON', 'EK'].includes(e.is_emri_turu) && e.statu === 'Kabul Bekliyor' ? ON_KOSULLAR : null;
    const hakedisDurumu = e.is_emri_turu === 'KN' ? null : await (await import('./hakedis_limit.js')).hakedisDurumu(b.db, e.kimlik); // HKD-1, HKD-2
    // T3-104: kalem başına kalan miktar ve son ilerleme kayıtları (iade gerekçesiyle) firmaya gösterilir.
    for (const k of kalemler as { aciklama: string; kalan?: number }[]) k.kalan = (await ilerlemeKalani(b.db, e.kimlik, k.aciklama)).kalan;
    const ilerlemeler = (await b.db.query(`SELECT kimlik, aciklama, miktar, zaman, dogrulandi, iade_gerekcesi FROM is_emri_ilerleme WHERE is_emri_ref = $1 ORDER BY zaman DESC LIMIT 20`, [e.kimlik])).rows.map((x) => ({ kimlik: x.kimlik, kalem: x.aciklama, miktar: Number(x.miktar), zaman: x.zaman, durum: x.dogrulandi ? 'Doğrulandı' : x.iade_gerekcesi ? 'İade Edildi' : 'Doğrulama Bekliyor', iadeGerekcesi: x.iade_gerekcesi }));
    const ilerlemeKaniti = hakedisDurumu?.nihai ? Boolean(await (await import('./ticari.js')).sonIlerlemeKaniti(b.db, e.kimlik)) : false; // K35: nihai hakedişte kanıt ikinci kez istenmez
    // U2-008 (K37): keşifsiz teklif izninde firma keşif iş emrini ayrıca kabul etmez; ekranda doğrudan Teknik Rapor ve Fiyat Teklifi adımı açılır.
    const kesifsizIzin = e.is_emri_turu === 'KN' && e.statu === 'Kabul Bekliyor' && Boolean((await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND kesifsiz_teklif_izni IS NOT NULL`, [e.dosya_ref])).rowCount);
    return { ...firmaGorunum(e), kalemler, ilerlemeler, guvenlik, bolgeler, faturaBildirimi, hakedisler, hakedisDurumu, ilerlemeKaniti, kesifTarihiGerekir, kesifZamani, kesifsizIzin, onKosullar, firmaOnKosul: e.firma_on_kosul ?? null, acilVarisZamani: e.is_emri_turu === 'AC' ? e.acil_varis_zamani ?? null : undefined }; // OND-07
  });

  // YG-224, YG-325: Kabul / Koşullu Kabul / Çekince / Ret; kabul onay koduyla tek adımda. Sessizlik kabul sayılmaz.
  s.post('/firma-portal/is-emri/:id/yanit', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsEmri((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { yanit?: string; aciklama?: string; kod?: string; kesifZamani?: string; sokumNumune?: boolean; sokumAciklama?: string; onKosul?: unknown };
    if (!e) return yok(y);
    if (e.statu !== 'Kabul Bekliyor') return y.code(409).send({ hata: 'Bu iş emri yanıt beklemiyor.' });
    if (!['Kabul', 'Koşullu Kabul', 'Çekince', 'Ret'].includes(g.yanit ?? '')) return y.code(400).send({ hata: 'Yanıtı seçmenizi rica ederiz.' });
    if (g.yanit !== 'Kabul' && !g.aciklama?.trim()) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    // F2b (CEO 26.12.2026): firma keşif iş emrini kabul ederken keşif tarihini ve saatini aynı ekranda girer (dosyada planlı keşif yoksa).
    const sh = await import('./saha.js');
    const kesifTarihi = g.yanit === 'Kabul' && e.is_emri_turu === 'KN' && await sh.firmaKesifTarihiGerekir(b.db, e.dosya_ref);
    let kesifZamani: Date | null = null;
    if (kesifTarihi) {
      kesifZamani = g.kesifZamani ? new Date(g.kesifZamani) : null;
      if (!kesifZamani || Number.isNaN(kesifZamani.getTime())) return y.code(400).send({ hata: 'Keşif tarihini ve saatini giriniz.' });
      if (kesifZamani.getTime() < Date.now() - 3_600_000) return y.code(400).send({ hata: 'Keşif tarihi ve saati geçmişte kalıyor; lütfen ileri bir tarih ve saat seçiniz.' });
    }
    // F4 (CEO 26.12.2026): onarım ve ek iş emrinde firma kabul ederken sağlanan ön koşulların listesi gelir (listede olmayan eksik sayılır; liste YG-368 ile aynı). ÖNK-1 (CEO 02.01.2027): ekranda tek "Tüm ön koşullar sağlandı" kutusu; "Sağlanmayan var" seçilince yalnız sağlanmayan işaretlenir, ekran listeyi buna göre gönderir (kayıt ve iz aynen).
    const onKosulIster = g.yanit === 'Kabul' && ['ON', 'EK'].includes(e.is_emri_turu);
    const firmaOnKosul = onKosulIster ? [...new Set((Array.isArray(g.onKosul) ? g.onKosul : []).filter((x): x is string => typeof x === 'string' && ON_KOSULLAR.includes(x)))] : null;
    const sokum = g.yanit === 'Kabul' && e.is_emri_turu === 'KN' && g.sokumNumune === true; // AÇ-4
    const sokumAciklama = sokum ? (typeof g.sokumAciklama === 'string' ? g.sokumAciklama.trim().slice(0, 300) : '') || null : null;
    if (g.yanit === 'Kabul') {
      const h = (await b.db.query(`SELECT totp_gizli_sifreli, totp_son_adim FROM kullanici_hesabi WHERE kimlik = $1`, [o.kullanici])).rows[0];
      const adim = h.totp_gizli_sifreli && /^\d{6}$/.test(g.kod ?? '') ? totpDogrula(coz(h.totp_gizli_sifreli, b.anahtar), g.kod!, Number(h.totp_son_adim)) : null;
      // Statik 15: hesapta doğrulama uygulaması tanımlı değilse kod hiç tutmaz; kullanıcıya yanlış kod değil eksik kurulum söylenir (faktör kurulumu hesap kurtarma sürecindedir, YG-1156).
      if (!h.totp_gizli_sifreli) return y.code(409).send({ hata: 'Hesabınızda doğrulama uygulaması tanımlı olmadığından onay kodu üretilemez. Doğrulama uygulamasının hesabınıza tanımlanması için LGM ile iletişime geçiniz.' });
      if (!adim) return y.code(401).send({ hata: 'Onay kodu eşleşmedi; doğrulama uygulamanızdaki güncel kodu girmenizi rica ederiz.' /* U2-035 (K37): çözüm ortağına rica dili */ });
      await hesapGuncelle(b.db, { kimlik: o.kullanici }, { totp_son_adim: adim });
    }
    return islem(async (c) => {
      const statu = g.yanit === 'Kabul' ? 'Başlangıç Kontrolünde' : g.yanit === 'Ret' ? 'İptal' : 'Çekinceli';
      if (!(await c.query(`UPDATE is_emri SET statu = $2, firma_yaniti = $3, firma_kabul_eden_ref = $4, firma_kabul_zamani = now(), cekince_aciklamasi = $5, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Kabul Bekliyor'`, [e.kimlik, statu, g.yanit, o.kullanici, g.aciklama?.trim() || null])).rowCount) throw Object.assign(new Error('Bu iş emri yanıt beklemiyor.'), { statusCode: 409 }); // DNT-75
      const ds = (await c.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0].dosya_sorumlusu_ref;
      if (g.yanit === 'Kabul') await belgeUret(c, { tur: 'İş Emri', nesne: e.kimlik, dosya: e.dosya_ref }); // YG-224: kabul kaydı PDF'e basılır
      if (g.yanit === 'Kabul') await bld01Gonder(c, e.kimlik, b.webAdresi); // YG-1446
      // AÇ-4 (CEO 26.12.2026): "Keşifte söküm veya numune alma gerekir" isteğe bağlıdır; işaretlenirse beyan iş emrine yazılır, plan izinli işlemleri Söküm ve Numune alma ile kurulur
      // (önceden kurulmuş plana eklenir) ve Teknik Müdüre bilgi gider. İşaretlenmezse bugünkü gibi (izinli işlem yok).
      if (sokum) await c.query(`UPDATE is_emri SET kesif_sokum_numune = true, kesif_sokum_aciklamasi = $2, guncelleme_zamani = now() WHERE kimlik = $1`, [e.kimlik, sokumAciklama]);
      if (kesifZamani) await sh.firmaKesifPlani(c, b, e, kesifZamani, o.kullanici); // F2b
      if (sokum) await sh.firmaSokumNumuneBildir(c, e, sokumAciklama, o.kullanici);
      // F4: ön koşulların hepsi tamamsa ve plan / iş başı avansı engeli yoksa iş kendiliğinden başlar (Aktif, teslim tarihi, yat sahibine İşe Başlandı; ADM-4 A:
      // teslim tarihi sigortaya ilk İlerleme Özetiyle gider, ayrı gönderim yok). Eksik varsa Teknik Müdüre yalnız o zaman "İşe Başlama Kontrolü" kartı düşer.
      let basladi = false;
      if (firmaOnKosul) {
        await c.query(`UPDATE is_emri SET firma_on_kosul = $2 WHERE kimlik = $1`, [e.kimlik, firmaOnKosul]);
        const eksikOn = await onKosulEksikleri(c, e, firmaOnKosul);
        const engel = eksikOn.length ? null : await baslamaEngeli(c, e);
        const dsr = (await c.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0]?.dosya_sorumlusu_ref as string | null;
        if (!eksikOn.length && !engel && dsr) {
          await isiBaslat(c, e.kimlik, 'Başlanabilir', [], null); basladi = true;
          await izYaz(c, { aktor: null, eylem: 'İş Kendiliğinden Başladı', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, gerekce: 'F4, ÖNK-1: firma tüm işe başlama ön koşullarının sağlandığını bildirdi', sonuc: 'Başarılı', kanal: 'Sistem' });
        } else {
          const tm = (await c.query(`SELECT kullanici_ref FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND rol = 'Teknik Müdür' AND bitis_zamani IS NULL ORDER BY olusturma_zamani DESC LIMIT 1`, [e.dosya_ref])).rows[0]?.kullanici_ref as string | undefined;
          await kartAc(c, { tur: ISE_BASLAMA, kategori: 'islem', baslik: `${e.is_emri_no} · İşe Başlama Kontrolü`, ozet: (eksikOn.length ? `Firmanın sağlanmadı dediği ön koşul: ${eksikOn.join(', ')}. Ön koşul sağlanınca Başlanabilir, sağlanmadan başlanacaksa gerekçeyle Koşullu Başlanabilir seçiniz.` : `Ön koşullar tamam; iş kendiliğinden başlayamadı: ${engel ?? 'Dosya Sorumlusu atanmamış.'}`).slice(0, 1000), oncelik: e.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', ...(tm ? { sahipKullanici: tm } : { sahipRol: await rolId(c, 'Teknik Müdür') }), nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
        }
      }
      if (g.yanit !== 'Kabul' && ds) await kartAc(c, { tur: g.yanit === 'Ret' ? 'Firma Değiştir' : 'Firma Çekincesi', kategori: 'gorev', baslik: `${e.is_emri_no} · Firma ${g.yanit}`, ozet: g.aciklama!.trim().slice(0, 200), oncelik: e.oncelik === 'Kritik' ? 'Kritik' : 'Normal', sahipKullanici: ds, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: `İş Emri Yanıtı: ${g.yanit}`, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id, kanal: 'Firma Portalı' });
      // T3-155 (b): koşullu kabul çekince olarak işlenir; bu durum firmaya açıkça yazılır (YG-224, YG-325).
      return { statu: basladi ? 'Aktif' : statu, ...(g.yanit === 'Koşullu Kabul' ? { uyari: 'Koşullu kabulünüz çekince olarak kaydedildi; iş emri Çekinceli durumdadır. LGM koşullarınızı değerlendirip size dönecektir.' } : {}) };
    });
  });

  // V-1316 (TST-4 bulgusu): yurt dışı dosyada keşif LGM Teknik Uzmanınca yapılır, firmaya keşif iş emri açılmaz (YG-1486). Onaylı kapsamın
  // fiyatlandırılması için Dosya Sorumlusu veya Operasyon Müdürü uygun Çözüm Ortağına fiyat talebi gönderir; firma kapsamı görür ve fiyat girer.
  s.post('/dosya/:id/fiyat-talebi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { firma?: string };
    if (!UUID.test(id) || !(await dosyaErisimi(b.db, o.kullanici, id))) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol IN ('Dosya Sorumlusu', 'Operasyon Müdürü') AND bitis_zamani IS NULL`, [id, o.kullanici])).rowCount) return y.code(403).send({ hata: 'Fiyat talebini Dosya Sorumlusu veya Operasyon Müdürü gönderir.' });
    const d = (await b.db.query(`SELECT dosya_no, yurt_disi FROM dosya WHERE kimlik = $1`, [id])).rows[0];
    if (!d.yurt_disi) return y.code(409).send({ hata: 'Yurt içinde fiyat, keşif iş emri verilen firmadan alınır.' });
    if (!g.firma || !UUID.test(g.firma)) return y.code(400).send({ hata: 'Firmayı seçiniz.' });
    const uy = await firmaUygunlugu(b.db, g.firma); if (uy) return y.code(409).send({ hata: uy });
    if (!(await b.db.query(`SELECT 1 FROM kapsam_cetveli WHERE dosya_ref = $1 AND durum = 'Onaylı'`, [id])).rowCount) return y.code(409).send({ hata: 'Fiyat talebi için onaylı kapsam cetveli bekleniyor.' });
    const r = await b.db.query(`INSERT INTO firma_fiyat_talebi (dosya_ref, kurulus_ref, talep_eden_ref) VALUES ($1,$2,$3) ON CONFLICT (dosya_ref, kurulus_ref) DO NOTHING RETURNING kimlik`, [id, g.firma, o.kullanici]);
    if (!r.rowCount) return y.code(409).send({ hata: 'Bu firmaya fiyat talebi gönderilmiştir.' });
    const k = (await b.db.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [g.firma])).rows.map((x) => x.kullanici_ref as string);
    if (k.length) await bildir(b.db, { olay: `fiyat-talebi:${r.rows[0].kimlik}`, kullanicilar: k, baslik: `${d.dosya_no} Fiyat Talebi`, ozet: 'Onaylı kapsam için birim fiyatlarınız bekleniyor.', eposta: true });
    await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Fiyat Talebi Gönderildi', nesneTuru: 'Dosya', nesneKimligi: id, yeni: { firma: g.firma }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
    return { kimlik: r.rows[0].kimlik };
  });

  // YG-426, YG-1540: firma fiyatı yalnız firma ekranından girilir; geçerlilik 30 gün, kısaltılamaz.
  /**
   * DMO-13 (29.12.2026): eski akış keşif iş emrinde (paketsiz rapor) dosyanın teknik raporu ve fiyat teklifi başka bir iş emrinin keşif paketiyle iletildiyse veya dosyada
   * açık/karar almış ana teklif varsa firmadan ayrıca fiyat teklifi istenmez. Firmanın bu dosyada kendi teklifi veya açık fiyat talebi varsa mevcut akış sürer (null).
   */
  const baskaTeklifIletildi = async (dosya: string, kurulus: string): Promise<string | null> => {
    if ((await b.db.query(`SELECT 1 FROM firma_fiyat_teklifi x WHERE x.dosya_ref = $1 AND x.kurulus_ref = $2 AND x.durum <> 'Taslak' AND NOT EXISTS (SELECT 1 FROM kesif_paketi k WHERE k.firma_teklifi_ref = x.kimlik) UNION ALL SELECT 1 FROM firma_fiyat_talebi WHERE dosya_ref = $1 AND kurulus_ref = $2 LIMIT 1`, [dosya, kurulus])).rowCount) return null;
    const p = (await b.db.query(`SELECT e.is_emri_no FROM kesif_paketi p JOIN is_emri e ON e.kimlik = p.is_emri_ref WHERE p.dosya_ref = $1 AND p.durum IN ('Kontrolde', 'Onaylandı', 'İade Edildi') ORDER BY p.olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0];
    if (p) return p.is_emri_no as string;
    return ((await b.db.query(`SELECT teklif_no FROM fiyat_teklifi WHERE dosya_ref = $1 AND teklif_turu = 'Fiyat Teklifi' AND ana_teklif_ref IS NULL AND statu <> 'Yerine Geçti' ORDER BY olusturma_zamani DESC LIMIT 1`, [dosya])).rows[0]?.teklif_no as string | undefined) ?? null;
  };
  s.get('/firma-portal/dosya/:id/teklif-iletildi', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id) || !(await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND kurulus_ref = $2 AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal')`, [id, f])).rowCount) return yok(y);
    return { iletildi: await baskaTeklifIletildi(id, f) };
  });
  s.post('/firma-portal/dosya/:id/fiyat', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const g = (i.body ?? {}) as { kalemler?: { satir?: string; fiyat?: number }[] };
    const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id)) return yok(y);
    if (!(await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND kurulus_ref = $2 AND is_emri_turu = 'KN' AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal') UNION ALL SELECT 1 FROM firma_fiyat_talebi WHERE dosya_ref = $1 AND kurulus_ref = $2 LIMIT 1`, [id, f])).rowCount) return yok(y); // V-1316
    { const no = await baskaTeklifIletildi(id, f); if (no) return y.code(409).send({ hata: `Bu dosyanın teknik raporu ve fiyat teklifi ${no} ile iletildi; bu iş emrinde ayrıca fiyat teklifi gerekmez.` }); } // DMO-13
    const cetvel = (await b.db.query(`SELECT kimlik FROM kapsam_cetveli WHERE dosya_ref = $1 AND durum = 'Onaylı' ORDER BY surum DESC LIMIT 1`, [id])).rows[0];
    if (!cetvel) return y.code(409).send({ hata: 'Onaylı kapsam henüz hazır değildir.' });
    if (!g.kalemler?.length || g.kalemler.some((k) => !k.satir || !(sayiGirdi(k.fiyat) && Number(k.fiyat) >= 0))) return y.code(400).send({ hata: 'Her kalem için birim fiyat giriniz.' });
    const satirlar = new Set((await b.db.query(`SELECT kimlik FROM kapsam_satiri WHERE cetvel_ref = $1`, [cetvel.kimlik])).rows.map((r) => r.kimlik as string));
    if (g.kalemler.some((k) => !satirlar.has(k.satir!))) return y.code(400).send({ hata: 'Kalem kapsamda değildir.' });
    const dosyaNo = (await b.db.query(`SELECT dosya_no FROM dosya WHERE kimlik = $1`, [id])).rows[0].dosya_no;
    const gun = await parametre(b.db, 'firma_teklif_gecerlilik_gun');
    return islem(async (c) => {
      const no = await altNumara(c, dosyaNo, 'FFT');
      const t = (await firmaFiyatTeklifiEkleFirma(c, [no, id, f, cetvel.kimlik, gun, o.kullanici])).rows[0];
      for (const k of g.kalemler!) await firmaFiyatKalemiKayitEkle(c, { teklif_ref: t.kimlik, satir_ref: k.satir, birim_fiyat_eur: k.fiyat }, []);
      // FKL-K6: kuyruktaki Diğer kalemin maliyet önerisi firmanın en son birim fiyatıyla güncellenir (kuyrukta olmayan satır atlanır).
      { const { kuyrukOneriYaz } = await import('./kartela_oneri.js'); for (const k of g.kalemler!) await kuyrukOneriYaz(c, { dosya: id, aciklama: '', fiyat: Number(k.fiyat), kaynak: `Çözüm Ortağı birim fiyatı (${no})`, satir: k.satir }); }
      await firmaFiyatTeklifiGuncelleToplamEur(c, [t.kimlik]);
      await firmaAralikIsaretle(c, t.kimlik); // YG-234, FKL-K4: üst sınırı aşan kalem işareti LGM ekranında; firma ekranında aynı uyarı (alt sınırın altı işaretlenmez).
      await teklifSayaciBaslat(c, id); // YG-199
      // YG-1599: firma fiyatı gelince Muhasebe ve Finans Uzmanının teklif görevi güncellenir; görev yoksa ve taslak teklif yoksa açılır.
      const ac = await kartGuncelle(c, { tur: 'Fiyat Teklifi Hazırla', nesne: String(cetvel.kimlik), durum: ['Bekliyor'] }, { ozetEk: ` Firma fiyatı geldi: ${no}.` });
      if (!ac && !(await c.query(`SELECT 1 FROM fiyat_teklifi WHERE dosya_ref = $1 AND statu IN ('Taslak', 'İç Onayda') LIMIT 1`, [id])).rowCount) {
        const ts = (await c.query(`SELECT ticari_sorumlu_ref FROM dosya WHERE kimlik = $1`, [id])).rows[0]?.ticari_sorumlu_ref as string | null;
        await kartAc(c, { tur: 'Fiyat Teklifi Hazırla', kategori: 'islem', baslik: `${dosyaNo} · Fiyat Teklifi Hazırla`, ozet: `Firma fiyatı geldi: ${no}.`, ...(ts ? { sahipKullanici: ts } : { sahipRol: await rolId(c, 'Muhasebe ve Finans Uzmanı') }), nesneTuru: 'Kapsam Cetveli', nesneKimligi: String(cetvel.kimlik) });
      }
      return { kimlik: t.kimlik, teklifNo: no };
    });
  });
  // Firma kapsamı fiyatsız görür (YG-293).
  s.get('/firma-portal/dosya/:id/kapsam', oturumlu, async (i, y) => {
    const o = i.oturum!; const { id } = i.params as { id: string }; const f = await firmam(o.kullanici);
    if (!f || !UUID.test(id) || !(await b.db.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND kurulus_ref = $2 AND statu NOT IN ('Taslak', 'İç Onayda', 'İptal') UNION ALL SELECT 1 FROM firma_fiyat_talebi WHERE dosya_ref = $1 AND kurulus_ref = $2 LIMIT 1`, [id, f])).rowCount) return yok(y); // V-1316: yurt dışında fiyat talebi
    const satirlar = (await b.db.query(`SELECT s.kimlik, s.satir_kodu, s.bolge_kodu, s.kartela_kodu, s.aciklama, s.miktar, s.birim FROM kapsam_satiri s JOIN kapsam_cetveli c ON c.kimlik = s.cetvel_ref WHERE c.dosya_ref = $1 AND c.durum = 'Onaylı' AND NOT EXISTS (SELECT 1 FROM tedarikci_teklif_kalemi x JOIN tedarikci_teklif_talebi t ON t.kimlik = x.talep_ref WHERE x.satir_ref = s.kimlik AND t.durum <> 'Süresi Doldu') ORDER BY s.satir_kodu`, [id])).rows; // YG-1427: tedarikçiye bağlı satırı firma fiyatlamaz
    // FKL-K4 (CEO 28.12.2026): kartelalı satırda fiyat aralığı (yalnız maliyet bandı) döner; LGM satış fiyatı ve katsayı firma ucuna gelmez. Kartelasız satırda aralık yoktur.
    const { maliyetBandi } = await import('./teklif_kesif.js');
    const bant = await parametre(b.db, 'bant_orani'); const sur = await yururlukSurumu(b.db);
    return Promise.all(satirlar.map(async (x) => {
      const m = x.kartela_kodu ? (await b.db.query(`SELECT maliyet_eur FROM kartela_kalemi WHERE kod = $1 AND surum = $2`, [x.kartela_kodu, sur])).rows[0]?.maliyet_eur ?? null : null;
      const bd = x.kartela_kodu ? await maliyetBandi(b.db, id, x.kartela_kodu, m, bant) : null;
      return { ...x, bandAlt: bd?.alt ?? null, bandUst: bd?.ust ?? null };
    }));
  });

  // YG-377: ilerleme miktar ve kanıtla; yalnız yüzde resmî ilerleme sayılmaz. YG-318: kapsam dışında iş durdurulur.
  s.post('/firma-portal/is-emri/:id/ilerleme', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsEmri((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { kalem?: string; miktar?: number; belge?: string };
    if (!e) return yok(y);
    if (e.statu !== 'Aktif') return y.code(409).send({ hata: 'İlerleme yalnız aktif iş emrinde girilir.' });
    // DMO-11: keşif ve kalemsiz iş emrinde kalem bazlı ilerleme girilmez; ne yapılacağı yazılır.
    if (e.is_emri_turu === 'KN') return y.code(400).send({ hata: "Keşif iş emrinde kalem ilerlemesi girilmez. Keşif bulgularınızı Teknik Rapor adımında yazıp Fiyat Teklifi adımında birim fiyatları girerek gönderiniz; LGM onayladığında iş emri kendiliğinden tamamlanır." });
    if (!(await b.db.query(`SELECT 1 FROM is_emri_kalemi WHERE is_emri_ref = $1 LIMIT 1`, [e.kimlik])).rowCount) return y.code(400).send({ hata: 'Bu iş emrinde kalem tanımlı değildir; ilerlemeyi Teknik Durum ve Ek İş bölümünden yazınız.' });
    if (!g.kalem || !(Number(g.miktar) > 0)) return y.code(400).send({ hata: 'Kalemi listeden seçip miktarı yazınız.' });
    if (!(await b.db.query(`SELECT 1 FROM is_emri_kalemi WHERE is_emri_ref = $1 AND aciklama = $2`, [e.kimlik, g.kalem])).rowCount) return y.code(400).send({ hata: 'Kalem bu iş emrinde değildir.' });
    if (!(await (await import('./belge.js')).isEmriBelgesiMi(b.db, g.belge, e.kimlik))) return y.code(400).send({ hata: 'İlerleme için önce kanıt yüklemenizi rica ederiz.' }); // DNT-11
    // Statik 31, YG-381: aynı görsel başka kayıtta kanıt olmaz; başka bir ilerlemede (iade edilen hariç) veya günlük kayıtta kullanılmış belge ilerleme kanıtı olamaz.
    if ((await b.db.query(`SELECT 1 FROM is_emri_ilerleme WHERE belge_ref = $1 AND iade_zamani IS NULL UNION ALL SELECT 1 FROM firma_gunluk_kaydi WHERE $1 = ANY(fotograflar) LIMIT 1`, [g.belge])).rowCount) return y.code(409).send({ hata: 'Bu fotoğraf başka bir kayıtta kanıt olarak kullanılmıştır; bu ilerleme için yeni fotoğraf yükleyiniz.' });
    const ie = await ilerlemeEngeli(b.db, e, g.kalem); if (ie) return y.code(409).send({ hata: ie });
    { const k = await ilerlemeKalani(b.db, e.kimlik, g.kalem); if (!k.olculemez && Number(g.miktar) > k.kalan + 1e-9) return y.code(409).send({ hata: `Miktar kalemin kalan miktarını aşıyor: kalan ${miktarMetni(k.kalan)} ${k.birim} (kalem ${miktarMetni(k.sinir)} ${k.birim}, teknik pay dahil; doğrulanmış ${miktarMetni(k.gerceklesen)}, doğrulama bekleyen ${miktarMetni(k.bekleyen)}). Miktarı kontrol ediniz.`, kalan: k.kalan }); } // T3-104
    const r = await b.db.query(`INSERT INTO is_emri_ilerleme (is_emri_ref, aciklama, miktar, belge_ref, giren_ref) VALUES ($1,$2,$3,$4,$5) RETURNING kimlik`, [e.kimlik, g.kalem, g.miktar, g.belge, o.kullanici]);
    return { kimlik: r.rows[0].kimlik };
  });
  s.post('/firma-portal/is-emri/:id/durdur', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsEmri((i.params as { id: string }).id, o.kullanici); const { neden } = (i.body ?? {}) as { neden?: string };
    if (!e) return yok(y);
    if (!neden?.trim()) return y.code(400).send({ hata: 'Neden zorunludur.' });
    if (e.statu !== 'Aktif') return y.code(409).send({ hata: 'İş emri aktif değildir.' });
    return islem(async (c) => {
      if (!(await c.query(`UPDATE is_emri SET statu = 'Durduruldu', durdurma_nedeni = $2, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Aktif'`, [e.kimlik, neden!.trim()])).rowCount) throw Object.assign(new Error('İş emri aktif değildir.'), { statusCode: 409 }); // DNT-75
      const ds = (await c.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0].dosya_sorumlusu_ref;
      await isDurduBildir(c, e, neden!.trim(), false, false, false); // YG-1437; firma kendisi durdurdu, BLD-79 gitmez
      if (ds) await kartAc(c, { tur: 'İş Durduruldu', kategori: 'gorev', baslik: `${e.is_emri_no} · Firma İşi Durdurdu`, ozet: neden!.trim().slice(0, 200), oncelik: 'Yüksek', sahipKullanici: ds, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
      // OND-15: yeniden başlatma Teknik Müdürde; kart ona da düşer (İş Emirleri → Saha Kayıtları → İşi Yeniden Başlat).
      await kartAc(c, { tur: 'İş Durduruldu', kategori: 'gorev', baslik: `${e.is_emri_no} · Firma İşi Durdurdu · Yeniden Başlatma Kararı`, ozet: `${neden!.trim().slice(0, 160)} · Güvenli koşul sağlanınca İş Emirleri bölümündeki Saha Kayıtlarından İşi Yeniden Başlat ile başlatınız.`, oncelik: 'Yüksek', sahipRol: await rolId(c, 'Teknik Müdür'), nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, ayrik: ['tm'] });
      return { tamam: true };
    });
  });
  s.post('/firma-portal/is-emri/:id/tamamlandi', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await firmaIsEmri((i.params as { id: string }).id, o.kullanici);
    if (!e) return yok(y);
    if (e.statu !== 'Aktif') return y.code(409).send({ hata: 'İş emri aktif değildir.' });
    // DMO-12: paketli keşif iş emri Teknik Rapor ve Fiyat Teklifi gönderimiyle tamamlanır; eski akışta (paketsiz rapor) İş Tamamlandı sürer.
    if (e.is_emri_turu === 'KN' && (await b.db.query(`SELECT 1 FROM kesif_paketi WHERE is_emri_ref = $1`, [e.kimlik])).rowCount) return y.code(409).send({ hata: 'Keşif iş emri, Teknik Rapor ve Fiyat Teklifiniz LGM tarafından onaylandığında kendiliğinden tamamlanır.' });
    const te = await ilerlemeEngeli(b.db, { ...e, calisma_izni_gerekli: false }, null); if (te) return y.code(409).send({ hata: te });
    const c = await b.db.connect(); let tamamlanan = 0;
    try {
      await c.query('BEGIN');
      if (!((await c.query(`UPDATE is_emri SET statu = 'Tamamlandı', firma_tamamlama_zamani = now(), guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Aktif'`, [e.kimlik]))).rowCount) { await c.query('ROLLBACK'); return y.code(409).send({ hata: 'İş emri aktif değildir.' }); } /* DNT-30 */ // YG-386: firma bildirimi teknik kabul değildir.
      // İLR-1 (CEO 02.01.2027, karar 116): "İş Tamamlandı" ilerlemeyi %100 yapar. Her kalemin kalan miktarı (kalem miktarı − doğrulanmış − doğrulama bekleyen) firma beyanı
      // olarak ilerlemeye yazılır; ayrı doğrulama adımı yoktur, hakediş doğrulamasında ve teknik kabulde diğer kayıtlarla birlikte doğrulanır (SDL-K13). Teknik pay eklenmez.
      for (const k of (await c.query(`SELECT k.aciklama, sum(k.miktar)::float8 miktar, sum(coalesce(k.gerceklesen_miktar, 0))::float8 gerceklesen,
          coalesce((SELECT sum(i.miktar) FROM is_emri_ilerleme i WHERE i.is_emri_ref = $1 AND i.aciklama = k.aciklama AND NOT i.dogrulandi AND i.iade_zamani IS NULL), 0)::float8 bekleyen
          FROM is_emri_kalemi k WHERE k.is_emri_ref = $1 GROUP BY k.aciklama`, [e.kimlik])).rows as { aciklama: string; miktar: number; gerceklesen: number; bekleyen: number }[]) {
        const kalan = Math.round((k.miktar - k.gerceklesen - k.bekleyen) * 1000) / 1000;
        if (kalan > 0) { await c.query(`INSERT INTO is_emri_ilerleme (is_emri_ref, aciklama, miktar, belge_ref, giren_ref) VALUES ($1,$2,$3,NULL,$4)`, [e.kimlik, k.aciklama, kalan, o.kullanici]); tamamlanan++; }
      }
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İş Tamamlandı Bildirildi', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { kalanMiktariTamamlananKalem: tamamlanan }, gerekce: 'İLR-1: İş Tamamlandı ilerlemeyi %100 yapar; kalan miktarlar firma beyanı olarak yazıldı', sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      await c.query('COMMIT');
    } catch (x) { await c.query('ROLLBACK'); throw x; } finally { c.release(); }
    return { statu: 'Tamamlandı', tamamlananKalem: tamamlanan };
  });

  const lgmIsEmri = async (id: string, k: string) => {
    if (!UUID.test(id)) return undefined;
    const e = (await b.db.query(`SELECT e.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.oncelik, d.yazisma_dili FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kimlik = $1`, [id])).rows[0];
    return e && await dosyaErisimi(b.db, k, e.dosya_ref) ? e : undefined;
  };
  const ekipteMi = async (dosya: string, k: string, r: string[]) => Boolean((await b.db.query(`SELECT 1 FROM dosya_ekibi_atamasi WHERE dosya_ref = $1 AND kullanici_ref = $2 AND rol = ANY($3) AND bitis_zamani IS NULL`, [dosya, k, r])).rowCount);
  const TEKNIK = ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)', 'Saha Koordinatörü'];

  // YG-1660: firma işi bırakırsa iş emri kapanır, Dosya Sorumlusuna firma değiştirme görevi açılır; rücu ve mahsup için hakediş, kesinti ve ödeme bilgisi Muhasebe ve Finans Uzmanına gider.
  // DNT-Ö3 (CEO 17.12.2026): Dosya Sorumlusu (veya Yedek) firmanın çekincesini gerekçesiyle kabul ederse iş emri Başlangıç Kontrolüne geçer;
  // reddederse iş emri iptal olur ve firma değiştirme görevi açılır. Firma kararı portal bildirimiyle öğrenir.
  s.post('/is-emri/:id/cekince-karari', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici); const g = (i.body ?? {}) as { karar?: string; gerekce?: string };
    if (!e) return yok(y);
    const d = (await b.db.query(`SELECT dosya_sorumlusu_ref, yedek_sorumlu_ref, dosya_no FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0];
    if (d.dosya_sorumlusu_ref !== o.kullanici && d.yedek_sorumlu_ref !== o.kullanici) return y.code(403).send({ hata: 'Çekince kararını Dosya Sorumlusu veya Yedek Sorumlu verir.' });
    if (!['Kabul', 'Ret'].includes(g.karar ?? '')) return y.code(400).send({ hata: 'Kararı seçiniz.' });
    const gerekce = g.gerekce?.trim(); if (!gerekce) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    if (e.statu !== 'Çekinceli') return y.code(409).send({ hata: 'İş emri çekinceli değildir.' });
    return islem(async (c) => {
      const yeni = g.karar === 'Kabul' ? 'Başlangıç Kontrolünde' : 'İptal';
      if (!(await c.query(`UPDATE is_emri SET statu = $2, durdurma_nedeni = CASE WHEN $2 = 'İptal' THEN $3 ELSE durdurma_nedeni END, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Çekinceli'`, [e.kimlik, yeni, `Çekince reddedildi: ${gerekce}`])).rowCount) throw Object.assign(new Error('İş emri çekinceli değildir.'), { statusCode: 409 });
      await kartKapat(c, 'Firma Çekincesi', e.kimlik);
      if (g.karar === 'Kabul') { await belgeUret(c, { tur: 'İş Emri', nesne: e.kimlik, dosya: e.dosya_ref }); await bld01Gonder(c, e.kimlik, b.webAdresi); } // kabul kaydı ve çekince belgeye basılır; yat sahibine doğrudan kabuldeki BLD-01 (YG-1446)
      else await kartAc(c, { tur: 'Firma Değiştir', kategori: 'gorev', baslik: `${e.is_emri_no} · Çekince Reddedildi`, ozet: gerekce.slice(0, 200), oncelik: e.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', sahipKullanici: d.dosya_sorumlusu_ref ?? o.kullanici, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
      if (e.firma_kabul_eden_ref) await bildir(c, { olay: `cekince-karar:${e.kimlik}`, kullanicilar: [e.firma_kabul_eden_ref], baslik: `${e.is_emri_no} · Çekinceniz ${g.karar === 'Kabul' ? 'Kabul Edildi' : 'Kabul Edilmedi'}`, ozet: gerekce.slice(0, 200), oncelik: 'Yüksek' });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: `Firma Çekincesi: ${g.karar}`, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, eski: { statu: 'Çekinceli', cekince: e.cekince_aciklamasi }, yeni: { statu: yeni }, gerekce, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { statu: yeni };
    });
  });
  s.post('/is-emri/:id/firma-birakti', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici); const gerekce = ((i.body ?? {}) as { gerekce?: string }).gerekce?.trim();
    if (!e) return yok(y);
    const ds = (await b.db.query(`SELECT dosya_sorumlusu_ref FROM dosya WHERE kimlik = $1`, [e.dosya_ref])).rows[0].dosya_sorumlusu_ref;
    if (ds !== o.kullanici) return y.code(403).send({ hata: 'Firmanın işi bıraktığını Dosya Sorumlusu kaydeder.' });
    if (!['Kabul Bekliyor', 'Başlangıç Kontrolünde', 'Aktif', 'Çekinceli', 'Durduruldu'].includes(e.statu)) return y.code(409).send({ hata: 'İş emri bu durumda kapatmaya uygun değildir; iş emrinin durumunu kontrol etmenizi rica ederiz.' });
    if (!gerekce) return y.code(400).send({ hata: 'Gerekçe zorunludur.' });
    return islem(async (c) => {
      await c.query(`UPDATE is_emri SET statu = 'İptal', durdurma_nedeni = $2, guncelleme_zamani = now() WHERE kimlik = $1`, [e.kimlik, `Firma işi bıraktı: ${gerekce}`]);
      await kartKapat(c, 'Firma Çekincesi', e.kimlik); // DNT-120: çekinceli iş emri iptal edilince çekince görevi açık kalıyordu
      const h = (await c.query(`SELECT coalesce(sum(h.bu_donem_brut), 0) AS brut, coalesce(sum(h.kesinti), 0) AS kesinti, coalesce((SELECT sum(x.tutar_eur) FROM odeme_talimati x JOIN hakedis z ON z.kimlik = x.hakedis_ref WHERE z.is_emri_ref = $1 AND x.durum = 'Ödendi'), 0) AS odenen FROM hakedis h WHERE h.is_emri_ref = $1 AND h.statu <> 'Reddedildi'`, [e.kimlik])).rows[0];
      await kartAc(c, { tur: 'Firma Değiştir', kategori: 'gorev', baslik: `${e.is_emri_no} · Firma İşi Bıraktı`, ozet: gerekce.slice(0, 200), oncelik: e.oncelik === 'Kritik' ? 'Kritik' : 'Yüksek', sahipKullanici: o.kullanici, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik });
      const mfm = await rolSahipleri(c, await rolId(c, 'Muhasebe ve Finans Uzmanı'));
      await bildir(c, { olay: `firma-birakti:${e.kimlik}`, kullanicilar: mfm, baslik: `${e.is_emri_no} · Firma İşi Bıraktı · Rücu ve Mahsup`, ozet: `Hakediş brüt ${tutar(Number(h.brut))} EUR, kesinti ${tutar(Number(h.kesinti))} EUR, ödenen ${tutar(Number(h.odenen))} EUR. Rücu ve mahsup değerlendirmesi rica olunur.`, oncelik: 'Yüksek' });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Firma İşi Bıraktı', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { gerekce }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { statu: 'İptal' };
    });
  });

  // YG-1597, YG-042, KSF-1: keşif iş emrini Dosya Sorumlusu firmaya gönderir; keşif süresi gönderimle başlar.
  s.post('/is-emri/:id/firmaya-gonder', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici);
    if (!e) return yok(y);
    if (!(await ekipteMi(e.dosya_ref, o.kullanici, ['Dosya Sorumlusu', 'Yedek Sorumlu']))) return y.code(403).send({ hata: 'Keşif iş emrini Dosya Sorumlusu firmaya gönderir.' });
    if (e.is_emri_turu !== 'KN' || e.statu !== 'Taslak') return y.code(409).send({ hata: 'Yalnız gönderilmemiş keşif iş emri firmaya gönderilir.' });
    const engel = await firmaUygunlugu(b.db, e.kurulus_ref, null); if (engel) return y.code(409).send({ hata: engel });
    return islem(async (c) => {
      const onceki = (await c.query(`SELECT 1 FROM is_emri WHERE dosya_ref = $1 AND is_emri_turu = 'KN' AND kimlik <> $2 AND yayim_zamani IS NOT NULL LIMIT 1`, [e.dosya_ref, e.kimlik])).rowCount;
      const simdi = new Date(); await yayimla(c, e, simdi);
      if (!onceki) { const d = (await c.query(`SELECT oncelik, (SELECT km FROM kesif k WHERE k.dosya_ref = x.kimlik ORDER BY k.planlanan_baslangic DESC LIMIT 1) km FROM dosya x WHERE x.kimlik = $1`, [e.dosya_ref])).rows[0]; await sureKur(c, { tur: 'Keşif', oncelik: d.oncelik, baslangic: simdi, dosya: e.dosya_ref, km: d.km === null ? null : Number(d.km) }); }
      await kartKapat(c, 'Firmaya Gönder', e.kimlik);
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif İş Emri Firmaya Gönderildi', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { statu: 'Kabul Bekliyor' };
    });
  });

  /**
   * SDL-K10 (CEO 31.12.2026): firma keşif iş emrini kabul etmeden önce dosyanın Teknik Müdürü firmayı değiştirir. Eski firmanın iş emri İptal olur (firmaya iptal bildirimi
   * firma_ek.ts ile gider), aynı yer, kapsam ve mali limitle yeni firmaya keşif iş emri bütün denetimlerle (POST /dosya/:id/is-emri) yayımlanır. Biri tutmazsa hiçbir şey değişmez.
   */
  s.post('/is-emri/:id/firma-degistir', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici); const { firma } = (i.body ?? {}) as { firma?: string };
    if (!e) return yok(y);
    if (!(await ekipteMi(e.dosya_ref, o.kullanici, ['Teknik Müdür'])) && !(await (await import('./dosya_rolu.js')).dosyaRolunuTasir(b.db, e.dosya_ref, o.kullanici, 'Teknik Müdür'))) return y.code(403).send({ hata: 'Keşif firmasını dosyanın Teknik Müdürü değiştirir.' });
    if (e.is_emri_turu !== 'KN' || e.statu !== 'Kabul Bekliyor' || e.firma_kabul_zamani) return y.code(409).send({ hata: 'Firma yalnız kabul edilmemiş keşif iş emrinde değiştirilir.' });
    if (!firma || !UUID.test(firma)) return y.code(400).send({ hata: 'Yeni firmayı seçiniz.' });
    if (firma === e.kurulus_ref) return y.code(409).send({ hata: 'Seçilen firma iş emrinin bugünkü firmasıdır; başka bir firma seçiniz.' });
    return islem(async (c) => {
      if (!(await c.query(`UPDATE is_emri SET statu = 'İptal', durdurma_nedeni = 'Teknik Müdür firmayı değiştirdi (SDL-K10)', guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Kabul Bekliyor' AND firma_kabul_zamani IS NULL`, [e.kimlik])).rowCount)
        throw Object.assign(new Error('Firma bu arada iş emrine yanıt verdi; sayfayı yenileyiniz.'), { statusCode: 409 });
      await kartlariKapat(c, { nesne: e.kimlik, durum: ['Bekliyor', 'İade Edildi'] }, 'Geri Çekildi');
      const r = await isEmriIcCagri!(c, o.kullanici, e.dosya_ref, { tur: 'KN', firma, yer: e.uygulama_yeri, kapsam: String(e.kapsam ?? '').split('\n\nİlk Kapsam:')[0], bedel: Number(e.firma_bedeli_eur ?? 0), secimGerekcesi: `Teknik Müdür firmayı değiştirdi (önceki iş emri ${e.is_emri_no})` });
      if (r.kod !== 200) throw Object.assign(new Error(String(r.govde.hata ?? 'Yeni firmaya iş emri açılamadı.')), { statusCode: r.kod });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'Keşif Firması Değiştirildi', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, eski: { firma: e.kurulus_ref }, yeni: { firma, isEmri: r.govde.isEmriNo }, sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { isEmriNo: r.govde.isEmriNo, kimlik: r.govde.kimlik };
    });
  });

  /**
   * YG-368, YG-370, YG-402: işe başlama ön koşullarından eksik olanlar. Absorban ve bariyer keşifte aranmaz; firmanın kullanılabilir işaretli ekipmanında kalibrasyon
   * belgesi süresi geçmişse eksik sayılır. F4: firma kabulünde de (firmanın işaretlediği liste) aynı kural kullanılır.
   */
  const onKosulEksikleri = async (db: Pool | PoolClient, e: { is_emri_turu: string; kurulus_ref: string }, onKosul: string[] | undefined) => {
    const eksikOn = ON_KOSULLAR.filter((x) => !(e.is_emri_turu === 'KN' && x === 'Absorban ve Bariyer Mevcut') && !(onKosul ?? []).includes(x));
    const kal = (await db.query(`SELECT ad, seri_no FROM firma_ekipmani WHERE kurulus_ref = $1 AND kullanilabilir AND kalibrasyon_bitis < current_date ORDER BY ad`, [e.kurulus_ref])).rows;
    if (kal.length) eksikOn.push(`Ekipman Kalibrasyonu (${kal.map((x) => `${x.ad} ${x.seri_no}`).join(', ')})`);
    return eksikOn;
  };
  /** İşe başlama engelleri (plan, iş başı avansı); F4 (CEO 26.12.2026): başlangıç toplantısı isteğe bağlıdır, kaydı Dosya Sorumlusunda kalır ama başlamayı engellemez; K4-K2: yalnız gerekli olması durumunda yapılır. */
  const baslamaEngeli = async (db: Pool | PoolClient, e: { dosya_ref: string; is_emri_turu: string }) => await planEngeli(db, e.dosya_ref, e.is_emri_turu) ?? (e.is_emri_turu === 'ON' ? await isBasiAvansEngeli(db, e.dosya_ref) : null);
  /**
   * İş başlar: iş emri Aktif, teslim tarihi hesaplanır (SRE-1), yat sahibine "İşe Başlandı" (BLD-02, K-197 tamponlu tarih) gider. ADM-4 A (CEO 27.12.2026): sigortaya ayrı
   * teslim tarihi gönderimi (eski SRE-2 Dış Gönderim Teyidi kartı) açılmaz; tarih ilk İlerleme Özetinin sigorta metninde "Öngörülen teslim tarihi" satırıyla aynı çift teyitte gider. Başlangıç kontrolü ucu ve F4 kendiliğinden başlama aynı işlevi kullanır.
   */
  const isiBaslat = async (c: PoolClient, kimlik: string, sonuc: string, eksikOn: string[], gerekce: string | null) => {
    const e = (await c.query(`SELECT e.*, d.dosya_no, (SELECT yat_adi FROM yat WHERE kimlik = d.yat_ref) yat_adi, d.yazisma_dili FROM is_emri e JOIN dosya d ON d.kimlik = e.dosya_ref WHERE e.kimlik = $1`, [kimlik])).rows[0];
    if (!(await c.query(`UPDATE is_emri SET baslangic_sonucu = $2, statu = CASE WHEN $2 = 'Bekletilir' THEN statu ELSE 'Aktif' END, eksik_on_kosullar = $3, on_kosul_gerekcesi = $4, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Başlangıç Kontrolünde'`, [kimlik, sonuc, eksikOn, gerekce])).rowCount) throw Object.assign(new Error('İş emri başlangıç kontrolünde değildir.'), { statusCode: 409 }); // DNT-75
    if (sonuc !== 'Bekletilir' && e.is_emri_turu !== 'KN') {
      const teslimT = await (await import('./teslim_sure.js')).teslimTarihiKur(c, e); // SRE-1
      const t = (await c.query(`SELECT t.telefon, t.eposta, y.yat_adi FROM dosya_tarafi t JOIN dosya d ON d.kimlik = t.dosya_ref JOIN yat y ON y.kimlik = d.yat_ref WHERE t.dosya_ref = $1 AND t.taraf_rolu = 'Yat Sahibi' AND t.aktif AND NOT d.vefat_isareti LIMIT 1`, [e.dosya_ref])).rows[0];
      if (t) await yatTarafinaYaz(c, { olay: `bld02:${e.kimlik}`, kod: 'BLD-02', dil: dilKod(e.yazisma_dili), konu: `${e.dosya_no} İşe Başlandı`, telefon: t.telefon, eposta: t.eposta, alanlar: bld02Alanlari(t.yat_adi, new Date(), teslimT ?? e.hedef_bitis_tarihi, b.webAdresi) }); // K-197: yat sahibine tamponlu tarih
      // ADM-4 A: ilk İlerleme Özeti görevi ("Müşteri İlerleme Özetini Gönder", BLD-02 doğan görevi) eski teslim tarihi gönderimindeki koşulla (sigorta kaydı ve teslim tarihi)
      // ve dosya başına bir kez açılır (anahtar eski gönderiminkiyle aynı); teslim tarihi sigortaya bu özetin çift teyidinde gider.
      if (teslimT && (await c.query(`SELECT 1 FROM dosya_sigorta_kaydi WHERE dosya_ref = $1`, [e.dosya_ref])).rowCount) await doganGorevAc(c, 'BLD-02', e.dosya_no, `sigorta:BLD-02:${e.dosya_ref}`);
    }
    if (sonuc !== 'Bekletilir' && e.is_emri_turu !== 'KN') { const fk = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [e.kurulus_ref])).rows.map((r) => r.kullanici_ref as string); if (fk.length) await bildir(c, { olay: `ise-baslama:${kimlik}`, kullanicilar: fk, baslik: `${e.is_emri_no} · İşe Başlayabilirsiniz`, ozet: `${e.dosya_no}${e.yat_adi ? ` (${e.yat_adi})` : ''}: LGM işe başlamayı onayladı; ilerlemenizi iş emrinden girmenizi rica ederiz.` }); } // K35-Y6: firma bilgilenir, işlemi yapana "İş gitti" iletisi çıkar
    if (sonuc !== 'Bekletilir') await kartlariKapat(c, { tur: ISE_BASLAMA, nesne: kimlik, durum: ['Bekliyor'] }); // T3-135: Bekletilir sonucunda iş Başlangıç Kontrolünde kalır; kart sahibinde açık kalır
  };

  // YG-369: başlangıç kontrolü firma kabulünden sonra; Başlanabilir / Koşullu Başlanabilir / Bekletilir. BLD-02 yat sahibine.
  // F4 (CEO 26.12.2026): onarım ve ek iş emrinde ön koşulları firma kabulde işaretler; hepsi tamamsa iş kendiliğinden başlar. Bu uç eksik ön koşul olduğunda
  // (Teknik Müdüre "İşe Başlama Kontrolü" kartı) ve keşif / eski akış için kalır; dosyanın Teknik Müdürü de kontrolü yapabilir.
  s.post('/is-emri/:id/baslangic', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici); const { sonuc, onKosul, gerekce, altYuklenici } = (i.body ?? {}) as { sonuc?: string; onKosul?: string[]; gerekce?: string; altYuklenici?: string };
    if (!e) return yok(y);
    if (!(await ekipteMi(e.dosya_ref, o.kullanici, [...TEKNIK, 'Teknik Müdür']))) return y.code(403).send({ hata: 'Başlangıç kontrolünü Saha Koordinatörü, Teknik Uzman veya dosyanın Teknik Müdürü yapar.' });
    if (e.statu !== 'Başlangıç Kontrolünde') return y.code(409).send({ hata: 'İş emri başlangıç kontrolünde değildir.' });
    if (!['Başlanabilir', 'Koşullu Başlanabilir', 'Bekletilir'].includes(sonuc ?? '')) return y.code(400).send({ hata: 'Sonucu seçmenizi rica ederiz.' });
    // YG-368: eksik ön koşulla başlama ancak Koşullu ve gerekçeyle; Başlanabilir yalnız tamamı işaretliyse.
    const eksikOn = await onKosulEksikleri(b.db, e, onKosul);
    if (sonuc === 'Başlanabilir' && eksikOn.length) return y.code(409).send({ hata: `Başlama ön koşulu eksiktir: ${eksikOn.join(', ')}. Sapma gerekçesiyle Koşullu Başlanabilir seçmenizi rica ederiz.`, eksikler: eksikOn });
    if (sonuc === 'Koşullu Başlanabilir' && eksikOn.length && !gerekce?.trim()) return y.code(400).send({ hata: 'Eksik ön koşul için sapma gerekçesini yazmanızı rica ederiz.' });
    if (sonuc !== 'Bekletilir' && altYuklenici?.trim()) { const { altYukleniciEngeli } = await import('./kalan.js'); const ae = await altYukleniciEngeli(b.db, e.kimlik, altYuklenici.split(',')); if (ae) return y.code(409).send({ hata: ae }); } // YG-411
    if (sonuc !== 'Bekletilir') { const pe = await baslamaEngeli(b.db, e); if (pe) return y.code(409).send({ hata: pe }); }
    return islem(async (c) => {
      await isiBaslat(c, e.kimlik, sonuc!, eksikOn, gerekce?.trim() || null);
      return { statu: sonuc === 'Bekletilir' ? 'Başlangıç Kontrolünde' : 'Aktif' };
    });
  });
  // F4: firmanın işaretlediği ön koşullar (Teknik Müdürün kontrol ekranında hazır işaretli gelir).
  s.get('/is-emri/:id/on-kosullar', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici);
    if (!e) return yok(y);
    return { liste: ON_KOSULLAR.filter((x) => !(e.is_emri_turu === 'KN' && x === 'Absorban ve Bariyer Mevcut')), firma: e.firma_on_kosul ?? null, eksik: e.statu === 'Başlangıç Kontrolünde' ? await onKosulEksikleri(b.db, e, e.firma_on_kosul ?? []) : [] };
  });

  // YG-378: LGM doğrular; doğrulanan miktar ilerlemeye girer. YG-386: uygulayıcı kendi işini kabul edemez (ayrı hesap ve portal).
  s.get('/is-emri/:id/ilerlemeler', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici);
    if (!e) return yok(y);
    return (await b.db.query(`SELECT i.kimlik, i.aciklama, i.miktar, i.dogrulandi, (SELECT k.birim FROM is_emri_kalemi k WHERE k.is_emri_ref = i.is_emri_ref AND k.aciklama = i.aciklama LIMIT 1) birim FROM is_emri_ilerleme i WHERE i.is_emri_ref = $1 AND i.iade_zamani IS NULL ORDER BY i.zaman`, [e.kimlik])).rows; // T3-104: iade edilen kayıt listelenmez
  });
  // SDL-K13 (CEO 31.12.2026): Teknik Uzmanın ayrı ilerleme doğrulaması kalktı; kayıtlar hakediş doğrulanırken (ve teknik kabulde) birlikte doğrulanır
  // (bekleyenIlerlemeyiDogrula). Eski istemciler için uç açıklamalı yanıt döner.
  s.post('/is-emri/:id/ilerleme/:no/dogrula', oturumlu, async (i, y) => {
    const e = await lgmIsEmri((i.params as { id: string }).id, i.oturum!.kullanici);
    if (!e) return yok(y);
    return y.code(409).send({ hata: 'İlerleme ayrıca doğrulanmaz; hakediş doğrulanırken birlikte doğrulanır. Yanlış kaydı gerekçeyle firmaya iade edebilirsiniz.' });
  });
  // T3-104: teknik ekip yanlış ilerleme kaydını gerekçeyle firmaya iade eder; kayıt doğrulama beklemez, teknik kabulü engellemez, firma gerekçeyi görüp yeniden girer.
  s.post('/is-emri/:id/ilerleme/:no/iade', oturumlu, async (i, y) => {
    const o = i.oturum!; const p = i.params as { id: string; no: string }; const e = await lgmIsEmri(p.id, o.kullanici); const { gerekce } = (i.body ?? {}) as { gerekce?: string };
    if (!e) return yok(y);
    if (!(await ekipteMi(e.dosya_ref, o.kullanici, TEKNIK))) return y.code(403).send({ hata: 'İlerlemeyi teknik ekip iade eder.' });
    if (!gerekce?.trim()) return y.code(400).send({ hata: 'İade gerekçesini yazınız (örneğin miktar kalemin kalanını aşıyor).' });
    if (!/^\d+$/.test(p.no)) return yok(y);
    return islem(async (c) => {
      const r = (await c.query(`UPDATE is_emri_ilerleme SET iade_gerekcesi = $3, iade_eden_ref = $4, iade_zamani = now() WHERE kimlik = $1 AND is_emri_ref = $2 AND NOT dogrulandi AND iade_zamani IS NULL RETURNING aciklama, miktar`, [p.no, e.kimlik, gerekce.trim().slice(0, 500), o.kullanici])).rows[0];
      if (!r) throw Object.assign(new Error('Kayıt bulunamadı veya sonuçlandırılmış; sayfayı yenileyiniz.'), { statusCode: 404 });
      const kisiler = (await c.query(`SELECT kullanici_ref FROM kurulus_kullanici WHERE kurulus_ref = $1`, [e.kurulus_ref])).rows.map((x) => x.kullanici_ref as string);
      if (kisiler.length) await bildir(c, { olay: `ilerleme-iade:${p.no}`, kullanicilar: kisiler, baslik: `İlerleme Kaydı İade Edildi: ${e.is_emri_no}`, ozet: `${r.aciklama} · ${miktarMetni(Number(r.miktar))} · Gerekçe: ${gerekce.trim().slice(0, 200)}` });
      await izYaz(c, { aktor: o.kullanici, oturum: o.oturum, eylem: 'İlerleme Kaydı İade Edildi', nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, yeni: { kayit: p.no, kalem: r.aciklama, miktar: r.miktar }, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      return { tamam: true };
    });
  });

  // YG-387: firma işinin teknik kabulü (kısmi kabul dahil) LGM yetkilisince; YG-413: kanıt eksikse kapanmaz; YG-330: tehlikeli atık belgesi.
  s.post('/is-emri/:id/teknik-kabul', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici); const { sonuc, gerekce, garantiKaynagi } = (i.body ?? {}) as { sonuc?: string; gerekce?: string; garantiKaynagi?: string };
    if (!e) return yok(y);
    if (!(await ekipteMi(e.dosya_ref, o.kullanici, ['Teknik Uzman', 'Sorumlu Teknik Uzman (Koordinatör)']))) return y.code(403).send({ hata: 'Teknik kabulü Teknik Uzman verir.' });
    if (e.is_emri_turu === 'KN' && (await b.db.query(`SELECT 1 FROM kesif_paketi WHERE is_emri_ref = $1 LIMIT 1`, [e.kimlik])).rowCount) return y.code(409).send({ hata: 'Keşif iş emri Teknik Müdürün paket onayıyla tamamlanır; teknik kabul gerekmez.' }); // İZL-6, KOD-2: yalnız keşif paketli KN; paketsiz (eski akış) KN teknik kabulle kapanır
    // YG-649: Paket Kabulü iş devam ederken teslim edilen paketi kabul eder; Bekletmede gerekçeyle sonucu erteler.
    if (!['Kabul', 'Koşullu Kabul', 'Paket Kabulü', 'Ret', 'Bekletmede'].includes(sonuc ?? '')) return y.code(400).send({ hata: 'Sonucu seçiniz: Kabul, Koşullu Kabul, Paket Kabulü, Ret, Bekletmede.' });
    // YG-082: garanti tanımlı dosyada kabul edilen paketin garantisi kabul gününde başlar; kaynağı seçilir.
    const garantili = ['Kabul', 'Paket Kabulü'].includes(sonuc ?? '') && Boolean((await b.db.query(`SELECT 1 FROM dosya WHERE kimlik = $1 AND garanti_tanimli`, [e.dosya_ref])).rowCount);
    if (garantili && !GARANTI_KAYNAKLARI.includes(garantiKaynagi ?? '')) return y.code(400).send({ hata: `Garanti kaynağını seçiniz: ${GARANTI_KAYNAKLARI.join(', ')}.` });
    const garantiBaslat = async () => { if (garantili) await kabulKaydiEkleFirma(b.db, [e.dosya_ref, e.kimlik, sonuc === 'Paket Kabulü' ? 'Paket Kabulü' : 'Teknik Kabul', garantiKaynagi, o.kullanici]); };
    if (sonuc === 'Paket Kabulü' || sonuc === 'Bekletmede') {
      if (!gerekce?.trim()) return y.code(400).send({ hata: sonuc === 'Paket Kabulü' ? 'Kabul edilen paketi yazınız.' : 'Bekletme gerekçesini yazınız.' });
      if (!['Aktif', 'Tamamlandı'].includes(e.statu)) return y.code(409).send({ hata: 'İş emri aktif veya tamamlanmış olmalıdır.' });
      // T3-224: Paket Kabulü de görev ayrılığı ve kabul engellerinden (açık uygunsuzluk, test, Sonrası fotoğrafı) geçer; verilmiş kabul sonucu ezilmez.
      if (sonuc === 'Paket Kabulü') {
        { const ga = await (await import('./yetki_ek.js')).teknikKabulAyrimi(b.db, e, o.kullanici); if (ga) return y.code(403).send({ hata: ga }); }
        const ke = await kabulEngeli(b.db, e, sonuc); if (ke) return y.code(409).send({ hata: ke, ...(await import('./kalite.js')).kabulEngeliYonu(ke) });
      }
      if (!(await b.db.query(`UPDATE is_emri SET teknik_kabul_sonucu = $2, teknik_kabul_eden_ref = $3, guncelleme_zamani = now() WHERE kimlik = $1 AND teknik_kabul_sonucu IS DISTINCT FROM 'Kabul'`, [e.kimlik, sonuc, o.kullanici])).rowCount) return y.code(409).send({ hata: 'İş emrine teknik kabul verilmiştir; sonuç değiştirilemez.' });
      await garantiBaslat(); // YG-082
      await izYaz(b.db, { aktor: o.kullanici, oturum: o.oturum, eylem: `Teknik Kabul: ${sonuc}`, nesneTuru: 'İş Emri', nesneKimligi: e.kimlik, gerekce: gerekce.trim(), sonuc: 'Başarılı', adres: i.ip, iliski: i.id });
      // YG-399: kabul tamamlanamadıysa dosya Bekletmede işaretiyle izlenir (sayaç durmaz; 7 gün hedef).
      if (sonuc === 'Bekletmede' && !(await b.db.query(`SELECT 1 FROM beklemede_isareti WHERE dosya_ref = $1 AND kayit_referansi = $2 AND kaldirilma_zamani IS NULL`, [e.dosya_ref, e.kimlik])).rowCount)
        await beklemedeIsaretiEkleFirma(b.db, [e.dosya_ref, e.kimlik, o.kullanici, gerekce.trim().slice(0, 200)]);
      return { tamam: true };
    }
    if (e.statu !== 'Tamamlandı') return y.code(409).send({ hata: 'Firma işi tamamlandı bildirmemiştir.' });
    { const ga = await (await import('./yetki_ek.js')).teknikKabulAyrimi(b.db, e, o.kullanici); if (ga) return y.code(403).send({ hata: ga }); } // YG-1036, YG-1037
    const ke = await kabulEngeli(b.db, e, sonuc!); if (ke) return y.code(409).send({ hata: ke, ...(await import('./kalite.js')).kabulEngeliYonu(ke) }); // ZOR-1
    if (sonuc === 'Koşullu Kabul') return y.code(400).send({ hata: 'Koşullu kabul açık iş listesiyle ayrı kaydedilir.' });
    if (sonuc === 'Kabul') { // T3-224: kontrol listesi şartı yalnız ekranda değil sunucuda da: dosyada açılmış (iptal edilmemiş) liste olmalı ve bütün maddeleri yanıtlanmış olmalıdır.
      const kl = (await b.db.query(`SELECT count(DISTINCT k.kimlik)::int liste, count(m.kimlik) FILTER (WHERE m.sonuc IS NULL)::int yanitsiz FROM kontrol_listesi_kaydi k LEFT JOIN kontrol_listesi_maddesi m ON m.kayit_ref = k.kimlik WHERE k.dosya_ref = $1 AND k.statu <> 'İptal'`, [e.dosya_ref])).rows[0];
      if (!kl.liste) return y.code(409).send({ hata: 'Teknik kabul için önce kontrol listesini açıp maddeleri yanıtlayınız.' });
      if (kl.yanitsiz) return y.code(409).send({ hata: `Kontrol listesinde ${kl.yanitsiz} madde yanıt bekliyor; yanıtlayıp Teknik Kabul Ver deyiniz.` });
    }
    // SDL-K13: teknik kabulde (Kabul) firmanın doğrulanmamış ilerleme kayıtları teknik kabulü verenin doğrulamasıyla birlikte doğrulanır; ayrı adım beklenmez (T3-104 sınırı korunur).
    if (sonuc === 'Kabul') { const c = await b.db.connect(); try { await c.query('BEGIN'); await bekleyenIlerlemeyiDogrula(c, e.kimlik, e.dosya_ref, o.kullanici, 'teknik kabul'); await c.query('COMMIT'); } catch (x) { await c.query('ROLLBACK').catch(() => {}); throw x; } finally { c.release(); } }
    await beklemedeIsaretiKayitGuncelle(b.db, { kayit_referansi: esit(e.kimlik), neden: 'Kabul Bekletmede', kaldirilma_zamani: null }, { kaldirilma_zamani: SIMDI }); // YG-399, DNT-7: işaret yalnız kabul kaydedilirken kalkar; reddedilen istek işareti düşürmez
    // DNT-30: aynı iş emrine ikinci kabul verilmez (garanti kaydı ve faturasız iş bildirimi çift oluşuyordu); güncelleme koşullu ve garantiden önce.
    if (!((await b.db.query(`UPDATE is_emri SET teknik_kabul_sonucu = $2, teknik_kabul_eden_ref = $3, statu = CASE WHEN $2 = 'Ret' THEN 'Aktif' ELSE statu END, teknik_ret_sayisi = teknik_ret_sayisi + CASE WHEN $2 = 'Ret' THEN 1 ELSE 0 END, teknik_kabul_zamani = CASE WHEN $2 IN ('Kabul', 'Paket Kabulü') THEN now() ELSE teknik_kabul_zamani END, guncelleme_zamani = now() WHERE kimlik = $1 AND statu = 'Tamamlandı' AND teknik_kabul_sonucu IS DISTINCT FROM 'Kabul'`, [e.kimlik, sonuc, o.kullanici]))).rowCount) return y.code(409).send({ hata: 'Teknik kabul verilmiştir.' });
    await garantiBaslat(); // YG-082
    if (sonuc !== 'Ret') await (await import('./faturasiz.js')).faturasizIsIsle(b.db, { isEmri: e.kimlik }); // YG-1482: faturasız işte bildirim teknik kabul günü
    // F4 (CEO 26.12.2026): iş emri kendiliğinden kapanır; son iş emriyle dosya Kontrol aşamasına geçer ve Teknik Müdüre tek "Teknik Kabul Onayı" kartı düşer.
    if (sonuc === 'Kabul') await (await import('./teknik_kabul.js')).teknikKabulSonrasi(b.db, e.kimlik, o.kullanici);
    await (await import('./ana_adim_karti.js')).anaAdimKartlari(b.db, e.dosya_ref); // K32: Teknik Kabul kartı kapanır (ret olursa açık kalır)
    return { tamam: true };
  });
  s.post('/is-emri/:id/kapat', oturumlu, async (i, y) => {
    const o = i.oturum!; const e = await lgmIsEmri((i.params as { id: string }).id, o.kullanici); const { atikBelgesi } = (i.body ?? {}) as { atikBelgesi?: string };
    if (!e) return yok(y);
    if (!(await ekipteMi(e.dosya_ref, o.kullanici, ['Dosya Sorumlusu']))) return y.code(403).send({ hata: 'İş emrini Dosya Sorumlusu kapatır.' });
    if (!['Kabul', 'Koşullu Kabul'].includes(e.teknik_kabul_sonucu ?? '')) return y.code(409).send({ hata: 'İş emrini kapatmak için Teknik kabul bekleniyor.' });
    if (e.tehlikeli_atik && !atikBelgesi && !e.atik_teslim_belgesi_ref) return y.code(409).send({ hata: 'Kapanış için Tehlikeli atık teslim belgesi bekleniyor.' });
    if (!((await b.db.query(`UPDATE is_emri SET statu = 'Kapalı', kapanis_zamani = now(), atik_teslim_belgesi_ref = coalesce($2, atik_teslim_belgesi_ref), guncelleme_zamani = now() WHERE kimlik = $1 AND statu <> 'Kapalı'`, [e.kimlik, atikBelgesi ?? null]))).rowCount) return y.code(409).send({ hata: 'İş emri kapalıdır.' }); /* DNT-30 */
    await performansOlayIsle(b.db, e.kimlik); // YG-350: karne her iş emri kapanışında güncellenir
    return { statu: 'Kapalı' };
  });

}
